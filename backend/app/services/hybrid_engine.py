import json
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

class HybridRecommendationEngine:
    def __init__(self, db_engine: Engine, decay_lambda: float = 0.05, svd_components: int = 20):
        self.engine = db_engine
        self.decay_lambda = decay_lambda
        self.svd_components = svd_components

        self.products_df: pd.DataFrame = pd.DataFrame()
        self.compat_df: pd.DataFrame = pd.DataFrame()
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

        user_device = pd.read_sql(
            text("SELECT current_device_id FROM users WHERE id = :uid"),
            self.engine, params={"uid": user_id}
        )
        if not user_device.empty and pd.notna(user_device.iloc[0]["current_device_id"]):
            return "CROSS_SELL_ACCESSORY", int(user_device.iloc[0]["current_device_id"])

        return "EXPLORING_PHONE", None

    def recommend_for_user(self, user_id: str, top_k: int = 50) -> dict:
        if self.products_df.empty:
            self.fit_models()

        n_items = len(self.products_df)
        context, anchor_phone_id = self.detect_user_context(user_id)
        available_ids = set(pd.read_sql("""
            SELECT DISTINCT p.id FROM products p JOIN product_variants v ON p.id = v.product_id
            WHERE p.is_active AND v.stock_quantity > 0
        """, self.engine)["id"])

        user_aff_df = pd.read_sql(
            text("SELECT product_id, affinity_score, last_event_type FROM user_item_affinity WHERE user_id = :uid"),
            self.engine, params={"uid": user_id}
        )

        tfidf_scores = np.zeros(n_items)
        if not user_aff_df.empty:
            valid_rows = user_aff_df[user_aff_df["product_id"].isin(self.product_id_to_idx)]
            if not valid_rows.empty:
                item_indices = [self.product_id_to_idx[pid] for pid in valid_rows["product_id"]]
                weights = valid_rows["affinity_score"].values.reshape(-1, 1)
                user_profile_vec = np.asarray(
                    self.tfidf_matrix[item_indices].multiply(weights).sum(axis=0)
                ) / (weights.sum() + 1e-9)
                tfidf_scores = cosine_similarity(user_profile_vec, self.tfidf_matrix).flatten()

        svd_scores = np.zeros(n_items)
        if user_id in self.user_id_to_idx and self.svd_predicted_matrix.size > 0:
            u_idx = self.user_id_to_idx[user_id]
            svd_scores = self.svd_predicted_matrix[u_idx]

        compat_scores = np.zeros(n_items)
        incompatible_exact_accessories = set()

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
        if context == "CROSS_SELL_ACCESSORY":
            alpha, beta, gamma = 0.20, 0.25, 0.55
        elif num_interactions < 5 or user_id not in self.user_id_to_idx:
            alpha, beta, gamma = 0.80, 0.00, 0.20
        else:
            alpha, beta, gamma = 0.40, 0.50, 0.10

        final_scores = (alpha * tfidf_scores) + (beta * svd_scores) + (gamma * compat_scores)

        purchased_ids = set(
            user_aff_df[user_aff_df["last_event_type"] == "PURCHASE"]["product_id"]
        ) if not user_aff_df.empty else set()

        recommendations = []
        sorted_indices = np.argsort(final_scores)[::-1]

        anchor_phone_name = None
        if anchor_phone_id and anchor_phone_id in self.product_id_to_idx:
            anchor_phone_name = self.products_df.loc[
                self.product_id_to_idx[anchor_phone_id], "name"
            ]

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

# Singleton instance dùng chung cho toàn bộ Routers
rec_engine = HybridRecommendationEngine(db_engine=engine)
