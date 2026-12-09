import json
import unicodedata
import numpy as np
import pandas as pd
from datetime import datetime, timezone
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.decomposition import TruncatedSVD

from app.database import engine

EVENT_WEIGHTS = {
    "SEARCH": 1.0,
    "VIEW_DETAIL": 1.5,
    "DWELL_30S": 2.5,
    "COMPARE": 3.0,
    "WISHLIST": 3.0,
    "ADD_TO_CART": 4.0,
    "PURCHASE": 5.0
}


def fold_vietnamese(value: str) -> str:
    normalized = unicodedata.normalize("NFD", (value or "").lower())
    stripped = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    return stripped.replace("đ", "d").strip()


class HybridRecommendationEngine:
    def __init__(self, db_engine: Engine, decay_lambda: float = 0.05, svd_components: int = 20):
        self.engine = db_engine
        self.decay_lambda = decay_lambda
        self.svd_components = svd_components

        self.products_df: pd.DataFrame = pd.DataFrame()
        self.compat_df: pd.DataFrame = pd.DataFrame()
        self.tfidf_vectorizer: TfidfVectorizer | None = None
        self.tfidf_matrix = None
        self.product_id_to_idx: dict = {}
        self.idx_to_product_id: dict = {}
        self.user_id_to_idx: dict = {}
        self.svd_predicted_matrix: np.ndarray = np.array([])

    def sync_time_decay_affinity(self, target_user_id: str = None):
        where_clause = "WHERE user_id = :uid AND product_id IS NOT NULL" if target_user_id else "WHERE user_id IS NOT NULL AND product_id IS NOT NULL"
        query = text(f"""
            SELECT user_id::text, product_id, event_type, base_weight, created_at
            FROM user_behavior_logs
            {where_clause}
        """)
        params = {"uid": target_user_id} if target_user_id else {}
        logs_df = pd.read_sql(query, self.engine, params=params)

        if logs_df.empty:
            return

        now = datetime.now(timezone.utc)
        logs_df["created_at"] = pd.to_datetime(logs_df["created_at"], utc=True)
        logs_df["delta_days"] = ((now - logs_df["created_at"]).dt.total_seconds() / 86400.0).clip(lower=0.0)
        logs_df["decayed_score"] = logs_df["base_weight"] * np.exp(-self.decay_lambda * logs_df["delta_days"])

        logs_df = logs_df.sort_values("created_at")
        grouped = logs_df.groupby(["user_id", "product_id"]).agg(
            raw_affinity=("decayed_score", "sum"),
            interaction_count=("event_type", "count"),
            last_event_type=("event_type", "last"),
            last_interacted_at=("created_at", "max")
        ).reset_index()

        grouped["affinity_score"] = np.log1p(grouped["raw_affinity"]).round(4)

        upsert_sql = text("""
            INSERT INTO user_item_affinity 
                (user_id, product_id, affinity_score, interaction_count, last_event_type, last_interacted_at)
            VALUES 
                (:user_id, :product_id, :affinity_score, :interaction_count, :last_event_type, :last_interacted_at)
            ON CONFLICT (user_id, product_id) DO UPDATE SET
                affinity_score = EXCLUDED.affinity_score,
                interaction_count = EXCLUDED.interaction_count,
                last_event_type = EXCLUDED.last_event_type,
                last_interacted_at = EXCLUDED.last_interacted_at;
        """)
        with self.engine.begin() as conn:
            conn.execute(upsert_sql, grouped.to_dict(orient="records"))

    def fit_models(self):
        self.products_df = pd.read_sql(
            "SELECT id, name, product_type, base_price, tfidf_soup, avg_rating FROM products WHERE is_active = TRUE ORDER BY id",
            self.engine
        )
        self.compat_df = pd.read_sql(
            "SELECT phone_product_id, accessory_product_id, compatibility_level FROM device_compatibility",
            self.engine
        )

        if self.products_df.empty:
            return

        self.product_id_to_idx = {pid: idx for idx, pid in enumerate(self.products_df["id"])}
        self.idx_to_product_id = {idx: pid for pid, idx in self.product_id_to_idx.items()}

        tfidf = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        self.tfidf_vectorizer = tfidf
        self.tfidf_matrix = tfidf.fit_transform(self.products_df["tfidf_soup"].fillna(""))

        affinity_df = pd.read_sql(
            "SELECT user_id::text, product_id, affinity_score FROM user_item_affinity",
            self.engine
        )
        if not affinity_df.empty and affinity_df["user_id"].nunique() >= 2:
            pivot_matrix = affinity_df.pivot(
                index="user_id", columns="product_id", values="affinity_score"
            ).reindex(columns=self.products_df["id"], fill_value=0.0).fillna(0.0)

            self.user_id_to_idx = {uid: idx for idx, uid in enumerate(pivot_matrix.index)}
            R = pivot_matrix.values

            n_comp = min(self.svd_components, R.shape[0] - 1, R.shape[1] - 1)
            if n_comp >= 1:
                svd = TruncatedSVD(n_components=n_comp, random_state=42)
                U_Sigma = svd.fit_transform(R)
                R_hat = np.dot(U_Sigma, svd.components_)

                row_min = R_hat.min(axis=1, keepdims=True)
                row_max = R_hat.max(axis=1, keepdims=True)
                denom = np.where((row_max - row_min) == 0, 1.0, (row_max - row_min))
                self.svd_predicted_matrix = (R_hat - row_min) / denom

    def _context_from_recent_logs(self, recent_logs: pd.DataFrame, user_id: str | None = None) -> tuple[str, int | None]:
        if not recent_logs.empty:
            high_intent_phones = recent_logs[
                (recent_logs["product_type"] == "PHONE") &
                (recent_logs["event_type"].isin(["ADD_TO_CART", "PURCHASE"]))
            ]
            if not high_intent_phones.empty:
                return "CROSS_SELL_ACCESSORY", int(high_intent_phones.iloc[0]["product_id"])

            viewed_phones = recent_logs[recent_logs["product_type"] == "PHONE"]
            if not viewed_phones.empty:
                return "EXPLORING_PHONE", int(viewed_phones.iloc[0]["product_id"])

        if user_id:
            user_device = pd.read_sql(
                text("SELECT current_device_id FROM users WHERE id = :uid"),
                self.engine, params={"uid": user_id}
            )
            if not user_device.empty and pd.notna(user_device.iloc[0]["current_device_id"]):
                return "CROSS_SELL_ACCESSORY", int(user_device.iloc[0]["current_device_id"])

        return "EXPLORING_PHONE", None

    def detect_user_context(self, user_id: str) -> tuple[str, int | None]:
        query = text("""
            SELECT l.product_id, l.event_type, p.product_type
            FROM user_behavior_logs l
            JOIN products p ON l.product_id = p.id
            WHERE l.user_id = :uid
            ORDER BY l.created_at DESC
            LIMIT 10
        """)
        recent_logs = pd.read_sql(query, self.engine, params={"uid": user_id})
        return self._context_from_recent_logs(recent_logs, user_id=user_id)

    def _compute_hybrid_signals(
        self,
        user_id: str | None = None,
        session_id: str | None = None,
        include_search_history: bool = False,
    ) -> dict:
        if self.products_df.empty:
            self.fit_models()

        n_items = len(self.products_df)
        tfidf_scores = np.zeros(n_items)
        svd_scores = np.zeros(n_items)
        compat_scores = np.zeros(n_items)
        incompatible_exact_accessories: set[int] = set()
        purchased_ids: set[int] = set()
        recent_searches: list[tuple[str, float]] = []

        if user_id:
            context, anchor_phone_id = self.detect_user_context(user_id)
            user_aff_df = pd.read_sql(
                text("SELECT product_id, affinity_score, last_event_type FROM user_item_affinity WHERE user_id = :uid"),
                self.engine, params={"uid": user_id}
            )
        elif session_id:
            recent_logs = pd.read_sql(text("""
                SELECT l.product_id, l.event_type, l.base_weight, l.created_at, p.product_type
                FROM user_behavior_logs l
                JOIN products p ON l.product_id = p.id
                WHERE l.session_id = :sid
                ORDER BY l.created_at DESC
            """), self.engine, params={"sid": session_id})
            context, anchor_phone_id = self._context_from_recent_logs(recent_logs.head(10))
            if not recent_logs.empty:
                now = datetime.now(timezone.utc)
                logs_copy = recent_logs.copy()
                logs_copy["created_at"] = pd.to_datetime(logs_copy["created_at"], utc=True)
                logs_copy["delta_days"] = ((now - logs_copy["created_at"]).dt.total_seconds() / 86400.0).clip(lower=0.0)
                logs_copy["decayed_score"] = logs_copy["base_weight"] * np.exp(-self.decay_lambda * logs_copy["delta_days"])
                logs_copy = logs_copy.sort_values("created_at")
                user_aff_df = logs_copy.groupby("product_id").agg(
                    raw_affinity=("decayed_score", "sum"),
                    last_event_type=("event_type", "last"),
                ).reset_index()
                user_aff_df["affinity_score"] = np.log1p(user_aff_df["raw_affinity"]).round(4)
            else:
                user_aff_df = pd.DataFrame(columns=["product_id", "affinity_score", "last_event_type"])
        else:
            context, anchor_phone_id = "EXPLORING_PHONE", None
            user_aff_df = pd.DataFrame(columns=["product_id", "affinity_score", "last_event_type"])

        if not user_aff_df.empty and self.tfidf_matrix is not None:
            valid_rows = user_aff_df[user_aff_df["product_id"].isin(self.product_id_to_idx)]
            if not valid_rows.empty:
                item_indices = [self.product_id_to_idx[pid] for pid in valid_rows["product_id"]]
                weights = valid_rows["affinity_score"].values.reshape(-1, 1)
                user_profile_vec = np.asarray(
                    self.tfidf_matrix[item_indices].multiply(weights).sum(axis=0)
                ) / (weights.sum() + 1e-9)
                tfidf_scores = cosine_similarity(user_profile_vec, self.tfidf_matrix).flatten()
            purchased_ids = set(
                user_aff_df[user_aff_df["last_event_type"] == "PURCHASE"]["product_id"]
            )

        if include_search_history and (user_id or session_id):
            if user_id:
                search_sql = text("""
                    SELECT event_metadata ->> 'keyword' AS kw, created_at
                    FROM user_behavior_logs
                    WHERE user_id = :uid AND event_type = 'SEARCH'
                    ORDER BY created_at DESC LIMIT 20
                """)
                search_df = pd.read_sql(search_sql, self.engine, params={"uid": user_id})
            else:
                search_sql = text("""
                    SELECT event_metadata ->> 'keyword' AS kw, created_at
                    FROM user_behavior_logs
                    WHERE session_id = :sid AND event_type = 'SEARCH'
                    ORDER BY created_at DESC LIMIT 20
                """)
                search_df = pd.read_sql(search_sql, self.engine, params={"sid": session_id})

            if not search_df.empty:
                now = datetime.now(timezone.utc)
                seen_folded: dict[str, tuple[str, float]] = {}
                for _, srow in search_df.iterrows():
                    kw = (srow["kw"] or "").strip()
                    if not kw:
                        continue
                    folded = fold_vietnamese(kw)
                    if not folded:
                        continue
                    dt = pd.to_datetime(srow["created_at"], utc=True)
                    delta_days = max(0.0, (now - dt).total_seconds() / 86400.0)
                    decayed = float(EVENT_WEIGHTS["SEARCH"] * np.exp(-self.decay_lambda * delta_days))
                    if folded in seen_folded:
                        orig, prev = seen_folded[folded]
                        seen_folded[folded] = (orig, prev + decayed * 0.35)
                    else:
                        seen_folded[folded] = (kw, decayed)
                recent_searches = sorted(seen_folded.values(), key=lambda x: x[1], reverse=True)[:5]

                if recent_searches and self.tfidf_vectorizer is not None and self.tfidf_matrix is not None:
                    q_texts = [kw.lower() for kw, _ in recent_searches]
                    q_weights = np.array([w for _, w in recent_searches]).reshape(-1, 1)
                    q_vecs = self.tfidf_vectorizer.transform(q_texts)
                    combined_q_vec = np.asarray(q_vecs.multiply(q_weights).sum(axis=0)) / (q_weights.sum() + 1e-9)
                    search_tfidf = cosine_similarity(combined_q_vec, self.tfidf_matrix).flatten()
                    if tfidf_scores.max() > 0:
                        tfidf_scores = 0.78 * tfidf_scores + 0.22 * search_tfidf
                    else:
                        tfidf_scores = search_tfidf

        if user_id and user_id in self.user_id_to_idx and self.svd_predicted_matrix.size > 0:
            u_idx = self.user_id_to_idx[user_id]
            svd_scores = self.svd_predicted_matrix[u_idx]

        if anchor_phone_id is not None and not self.compat_df.empty:
            level_map = {"EXACT_FIT": 1.0, "POWER_MATCH": 0.85, "ECOSYSTEM": 0.70}
            matched = self.compat_df[self.compat_df["phone_product_id"] == anchor_phone_id]
            matched_acc_ids = set(matched["accessory_product_id"])

            for _, row in matched.iterrows():
                acc_id = int(row["accessory_product_id"])
                if acc_id in self.product_id_to_idx:
                    compat_scores[self.product_id_to_idx[acc_id]] = level_map.get(row["compatibility_level"], 0.5)

            other_exact = self.compat_df[
                (self.compat_df["phone_product_id"] != anchor_phone_id) &
                (self.compat_df["compatibility_level"] == "EXACT_FIT")
            ]
            incompatible_exact_accessories = set(other_exact["accessory_product_id"]) - matched_acc_ids

        num_interactions = len(user_aff_df)
        has_svd = bool(user_id and user_id in self.user_id_to_idx and self.svd_predicted_matrix.size > 0)
        if context == "CROSS_SELL_ACCESSORY":
            alpha, beta, gamma = 0.20, 0.25, 0.55
        elif num_interactions < 5 or not has_svd:
            alpha, beta, gamma = 0.80, 0.00, 0.20
        else:
            alpha, beta, gamma = 0.40, 0.50, 0.10

        final_scores = (alpha * tfidf_scores) + (beta * svd_scores) + (gamma * compat_scores)

        anchor_phone_name = None
        if anchor_phone_id and anchor_phone_id in self.product_id_to_idx:
            anchor_phone_name = self.products_df.loc[
                self.product_id_to_idx[anchor_phone_id], "name"
            ]

        return {
            "context": context,
            "anchor_phone_id": anchor_phone_id,
            "anchor_phone_name": anchor_phone_name,
            "tfidf_scores": tfidf_scores,
            "svd_scores": svd_scores,
            "compat_scores": compat_scores,
            "final_scores": final_scores,
            "beta": beta,
            "purchased_ids": purchased_ids,
            "incompatible_exact_accessories": incompatible_exact_accessories,
            "recent_searches": recent_searches,
        }

    def recommend_for_user(self, user_id: str, top_k: int = 50) -> dict:
        signals = self._compute_hybrid_signals(user_id=user_id, include_search_history=False)
        if self.products_df.empty:
            return {"user_id": user_id, "shopping_context": "EXPLORING_PHONE", "anchor_phone_id": None, "recommendations": []}

        context = signals["context"]
        anchor_phone_id = signals["anchor_phone_id"]
        anchor_phone_name = signals["anchor_phone_name"]
        tfidf_scores = signals["tfidf_scores"]
        svd_scores = signals["svd_scores"]
        compat_scores = signals["compat_scores"]
        final_scores = signals["final_scores"]
        beta = signals["beta"]
        purchased_ids = signals["purchased_ids"]
        incompatible_exact_accessories = signals["incompatible_exact_accessories"]

        available_ids = set(pd.read_sql("""
            SELECT DISTINCT p.id FROM products p JOIN product_variants v ON p.id = v.product_id
            WHERE p.is_active AND v.stock_quantity > 0
        """, self.engine)["id"])

        recommendations = []
        sorted_indices = np.argsort(final_scores)[::-1]

        for idx in sorted_indices:
            pid = int(self.idx_to_product_id[idx])
            score = float(final_scores[idx])

            if pid not in available_ids or pid in purchased_ids or pid in incompatible_exact_accessories or score <= 0:
                continue
            if context == "CROSS_SELL_ACCESSORY" and (
                self.products_df.loc[idx, "product_type"] != "ACCESSORY" or compat_scores[idx] <= 0
            ):
                continue

            if compat_scores[idx] > 0 and anchor_phone_name:
                reason = f"Phụ kiện tương thích chuẩn với {anchor_phone_name}"
                algo_tag = "COMPATIBILITY_BOOST"
            elif svd_scores[idx] > tfidf_scores[idx] and beta > 0:
                reason = "Khách hàng có cùng gu công nghệ với bạn cũng chọn sản phẩm này"
                algo_tag = "SVD_COLLABORATIVE"
            else:
                reason = "Cấu hình và phân khúc khớp với dòng sản phẩm bạn đang quan tâm"
                algo_tag = "TFIDF_CONTENT"

            recommendations.append({
                "product_id": pid,
                "name": self.products_df.loc[idx, "name"],
                "product_type": self.products_df.loc[idx, "product_type"],
                "base_price": float(self.products_df.loc[idx, "base_price"]),
                "score": round(score, 4),
                "reason": reason,
                "algo": algo_tag
            })
            if len(recommendations) >= top_k:
                break

        save_sql = text("""
            INSERT INTO user_recommendations (user_id, shopping_context, anchor_phone_id, recommended_items, updated_at)
            VALUES (:uid, :ctx, :anchor, CAST(:items AS jsonb), NOW())
            ON CONFLICT (user_id) DO UPDATE SET
                shopping_context = EXCLUDED.shopping_context,
                anchor_phone_id = EXCLUDED.anchor_phone_id,
                recommended_items = EXCLUDED.recommended_items,
                updated_at = NOW();
        """)
        with self.engine.begin() as conn:
            conn.execute(save_sql, {
                "uid": user_id,
                "ctx": context,
                "anchor": anchor_phone_id,
                "items": json.dumps(recommendations, ensure_ascii=False)
            })

        return {
            "user_id": user_id,
            "shopping_context": context,
            "anchor_phone_id": anchor_phone_id,
            "recommendations": recommendations
        }

    def suggest_search(
        self,
        query_text: str = "",
        user_id: str | None = None,
        session_id: str | None = None,
        limit: int = 6,
    ) -> dict:
        live_df = pd.read_sql(text("""
            SELECT p.id, p.name, p.slug, p.product_type, p.base_price, p.tfidf_soup,
                   p.avg_rating, COALESCE(p.review_count, 0) AS review_count,
                   p.featured_position, p.model_series, p.catalog_source_url,
                   b.name AS brand_name, c.name AS category_name,
                   v.id AS variant_id, COALESCE(v.price, p.base_price) AS display_price,
                   COALESCE(v.stock_quantity, 0) AS stock_quantity, v.image_url,
                   COALESCE(pop.popularity, 0.0) AS interaction_pop
            FROM products p
            JOIN brands b ON p.brand_id = b.id
            JOIN categories c ON p.category_id = c.id
            LEFT JOIN LATERAL (
                SELECT pv.id, pv.price, pv.stock_quantity, pv.image_url
                FROM product_variants pv
                WHERE pv.product_id = p.id
                ORDER BY (pv.stock_quantity > 0) DESC, pv.price ASC, pv.id ASC
                LIMIT 1
            ) v ON TRUE
            LEFT JOIN (
                SELECT product_id, SUM(affinity_score) AS popularity
                FROM user_item_affinity
                GROUP BY product_id
            ) pop ON pop.product_id = p.id
            WHERE p.is_active = TRUE
            ORDER BY p.id ASC
        """), self.engine)

        if live_df.empty:
            return {"query": query_text.strip(), "shopping_context": "EXPLORING_PHONE", "anchor_phone_id": None, "keywords": [], "suggestions": []}

        if self.products_df.empty or list(live_df["id"]) != list(self.products_df["id"]):
            self.fit_models()

        signals = self._compute_hybrid_signals(
            user_id=user_id, session_id=session_id, include_search_history=True
        )
        context = signals["context"]
        anchor_phone_id = signals["anchor_phone_id"]
        anchor_phone_name = signals["anchor_phone_name"]
        tfidf_scores = signals["tfidf_scores"]
        svd_scores = signals["svd_scores"]
        compat_scores = signals["compat_scores"]
        hybrid_scores = signals["final_scores"]
        beta = signals["beta"]
        purchased_ids = signals["purchased_ids"]
        incompatible_exact = signals["incompatible_exact_accessories"]
        recent_searches = signals["recent_searches"]

        n_items = len(live_df)
        pop_log = np.log1p(live_df["interaction_pop"].to_numpy(dtype=float))
        pop_norm = pop_log / (pop_log.max() if pop_log.max() > 0 else 1.0)
        rating_arr = live_df["avg_rating"].to_numpy(dtype=float) / 5.0
        rev_conf = np.minimum(1.0, np.log1p(live_df["review_count"].to_numpy(dtype=float)) / np.log1p(5.0))
        stock_arr = (live_df["stock_quantity"].to_numpy(dtype=int) > 0).astype(float)
        featured_arr = live_df["featured_position"].notna().to_numpy(dtype=float)

        popularity_prior = (
            0.38 * np.where(stock_arr > 0, 1.0, 0.25)
            + 0.27 * pop_norm
            + 0.20 * (rating_arr * np.maximum(0.35, rev_conf))
            + 0.15 * featured_arr
        )

        has_personal = float(hybrid_scores.max()) > 0
        if has_personal:
            personal_scores = 0.82 * hybrid_scores + 0.18 * popularity_prior + 0.05 * stock_arr
        else:
            personal_scores = popularity_prior

        q_clean = query_text.strip()
        q_fold = fold_vietnamese(q_clean)

        def item_reason_and_algo(idx: int, query_mode: bool = False) -> tuple[str, str]:
            if compat_scores[idx] > 0 and anchor_phone_name:
                return f"Tương thích với {anchor_phone_name}", "COMPATIBILITY_BOOST"
            if has_personal and hybrid_scores[idx] > 0.06:
                if svd_scores[idx] > tfidf_scores[idx] and beta > 0:
                    return "Xu hướng khách hàng cùng gu", "SVD_COLLABORATIVE"
                return "Phù hợp sở thích của bạn", "TFIDF_CONTENT"
            if query_mode:
                return str(live_df.loc[idx, "category_name"]), "QUERY_MATCH"
            if pd.notna(live_df.loc[idx, "featured_position"]):
                return "Mẫu máy nổi bật", "POPULAR"
            return "Được quan tâm nhiều", "POPULAR"

        suggestions = []
        keywords = []

        if not q_fold:
            ranked_indices = np.argsort(personal_scores)[::-1]
            for idx in ranked_indices:
                pid = int(live_df.loc[idx, "id"])
                if pid in purchased_ids or pid in incompatible_exact:
                    continue
                reason, algo = item_reason_and_algo(idx, query_mode=False)
                suggestions.append({
                    "product_id": pid,
                    "variant_id": int(live_df.loc[idx, "variant_id"]) if pd.notna(live_df.loc[idx, "variant_id"]) else None,
                    "name": str(live_df.loc[idx, "name"]),
                    "product_type": str(live_df.loc[idx, "product_type"]),
                    "brand_name": str(live_df.loc[idx, "brand_name"]),
                    "category_name": str(live_df.loc[idx, "category_name"]),
                    "price": float(live_df.loc[idx, "display_price"]),
                    "stock_quantity": int(live_df.loc[idx, "stock_quantity"]),
                    "image_url": live_df.loc[idx, "image_url"] if pd.notna(live_df.loc[idx, "image_url"]) else None,
                    "catalog_source_url": live_df.loc[idx, "catalog_source_url"] if pd.notna(live_df.loc[idx, "catalog_source_url"]) else None,
                    "score": round(float(personal_scores[idx]), 4),
                    "reason": reason,
                    "algo": algo,
                })
                if len(suggestions) >= limit:
                    break

            seen_kw: set[str] = set()
            for kw, weight in recent_searches[:3]:
                kf = fold_vietnamese(kw)
                if kf and kf not in seen_kw:
                    seen_kw.add(kf)
                    keywords.append({
                        "keyword": kw,
                        "score": round(min(0.99, 0.70 + 0.20 * min(1.5, weight)), 4),
                        "source": "recent",
                    })

            candidate_terms: list[tuple[str, float, str]] = []
            for idx in ranked_indices[:18]:
                pid = int(live_df.loc[idx, "id"])
                if pid in incompatible_exact:
                    continue
                sc = float(personal_scores[idx])
                ptype = str(live_df.loc[idx, "product_type"])
                series = live_df.loc[idx, "model_series"]
                if ptype == "PHONE" and pd.notna(series) and str(series).strip():
                    candidate_terms.append((str(series).strip(), sc, "recommended" if has_personal else "popular"))
                elif ptype == "ACCESSORY":
                    cat_name = str(live_df.loc[idx, "category_name"]).strip()
                    short_cat = cat_name.split("&")[0].strip() if "&" in cat_name else cat_name
                    if short_cat:
                        candidate_terms.append((short_cat, sc, "recommended" if has_personal else "popular"))
                brand = str(live_df.loc[idx, "brand_name"]).strip()
                if brand and ptype == "PHONE":
                    candidate_terms.append((brand, sc * 0.9, "recommended" if has_personal else "popular"))

            for term, sc, src in candidate_terms:
                tf = fold_vietnamese(term)
                if tf and tf not in seen_kw:
                    seen_kw.add(tf)
                    keywords.append({"keyword": term, "score": round(sc, 4), "source": src})
                if len(keywords) >= 6:
                    break
        else:
            q_tokens = [tok for tok in q_fold.split() if tok]
            lexical = np.zeros(n_items)
            for idx in range(n_items):
                name_f = fold_vietnamese(str(live_df.loc[idx, "name"]))
                brand_f = fold_vietnamese(str(live_df.loc[idx, "brand_name"]))
                cat_f = fold_vietnamese(str(live_df.loc[idx, "category_name"]))
                series_val = live_df.loc[idx, "model_series"]
                series_f = fold_vietnamese(str(series_val)) if pd.notna(series_val) else ""
                soup_f = fold_vietnamese(str(live_df.loc[idx, "tfidf_soup"] or ""))
                header_f = f"{brand_f} {name_f} {series_f} {cat_f}"

                if name_f.startswith(q_fold):
                    lexical[idx] = 1.0
                elif (series_f and series_f.startswith(q_fold)) or brand_f.startswith(q_fold) or cat_f.startswith(q_fold):
                    lexical[idx] = 0.92
                elif q_fold in name_f:
                    lexical[idx] = 0.85
                elif q_tokens and all(tok in header_f for tok in q_tokens):
                    lexical[idx] = 0.76
                elif q_tokens and all(tok in soup_f for tok in q_tokens):
                    lexical[idx] = 0.58
                elif len(q_tokens) >= 2:
                    matched_cnt = sum(1 for tok in q_tokens if tok in header_f or tok in soup_f)
                    if matched_cnt / len(q_tokens) >= 0.66:
                        lexical[idx] = 0.36 * (matched_cnt / len(q_tokens))

            query_tfidf = np.zeros(n_items)
            if self.tfidf_vectorizer is not None and self.tfidf_matrix is not None:
                q_vec = self.tfidf_vectorizer.transform([q_clean.lower()])
                query_tfidf = cosine_similarity(q_vec, self.tfidf_matrix).flatten()

            query_relevance = np.maximum(lexical, 0.85 * query_tfidf)
            combined = 0.65 * query_relevance + 0.35 * personal_scores

            for idx in range(n_items):
                pid = int(live_df.loc[idx, "id"])
                if pid in incompatible_exact:
                    name_f = fold_vietnamese(str(live_df.loc[idx, "name"]))
                    if not any(tok in name_f for tok in q_tokens if any(ch.isdigit() for ch in tok)):
                        combined[idx] *= 0.45

            ranked_indices = np.argsort(combined)[::-1]
            for idx in ranked_indices:
                if query_relevance[idx] < 0.15:
                    continue
                pid = int(live_df.loc[idx, "id"])
                reason, algo = item_reason_and_algo(idx, query_mode=True)
                suggestions.append({
                    "product_id": pid,
                    "variant_id": int(live_df.loc[idx, "variant_id"]) if pd.notna(live_df.loc[idx, "variant_id"]) else None,
                    "name": str(live_df.loc[idx, "name"]),
                    "product_type": str(live_df.loc[idx, "product_type"]),
                    "brand_name": str(live_df.loc[idx, "brand_name"]),
                    "category_name": str(live_df.loc[idx, "category_name"]),
                    "price": float(live_df.loc[idx, "display_price"]),
                    "stock_quantity": int(live_df.loc[idx, "stock_quantity"]),
                    "image_url": live_df.loc[idx, "image_url"] if pd.notna(live_df.loc[idx, "image_url"]) else None,
                    "catalog_source_url": live_df.loc[idx, "catalog_source_url"] if pd.notna(live_df.loc[idx, "catalog_source_url"]) else None,
                    "score": round(float(combined[idx]), 4),
                    "reason": reason,
                    "algo": algo,
                })
                if len(suggestions) >= limit:
                    break

            seen_kw = {q_fold}
            for kw, weight in recent_searches:
                kf = fold_vietnamese(kw)
                if q_fold in kf and kf not in seen_kw:
                    seen_kw.add(kf)
                    keywords.append({"keyword": kw, "score": round(min(0.99, 0.75 + 0.15 * weight), 4), "source": "recent"})
                if len(keywords) >= 4:
                    break

            for idx in ranked_indices:
                if len(keywords) >= 4 or query_relevance[idx] < 0.15:
                    break
                sc = float(combined[idx])
                series = live_df.loc[idx, "model_series"]
                cat_name = str(live_df.loc[idx, "category_name"]).strip()
                short_cat = cat_name.split("&")[0].strip() if "&" in cat_name else cat_name
                for term in (str(series).strip() if pd.notna(series) else "", short_cat, str(live_df.loc[idx, "brand_name"]).strip()):
                    tf = fold_vietnamese(term)
                    if term and tf not in seen_kw and (q_fold in tf or any(tok in tf for tok in q_tokens)):
                        seen_kw.add(tf)
                        keywords.append({
                            "keyword": term,
                            "score": round(sc, 4),
                            "source": "recommended" if has_personal else "popular",
                        })
                        break

        return {
            "query": q_clean,
            "shopping_context": context,
            "anchor_phone_id": anchor_phone_id,
            "keywords": keywords,
            "suggestions": suggestions,
        }

# Singleton instance dùng chung cho toàn bộ Routers
rec_engine = HybridRecommendationEngine(db_engine=engine)
