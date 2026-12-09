import { useId, useState } from "react";
import * as Select from "@radix-ui/react-select";
import type { VariantInfo } from "./ProductDetailClient";
import { configurationLabel } from "./variantName";

export function preferredVariant(variants: readonly VariantInfo[]) {
  return variants.find((item) => item.stock_quantity > 0) ?? variants[0];
}

interface Props {
  variants: VariantInfo[];
  value: VariantInfo;
  onChange: (variant: VariantInfo) => void;
}

interface VariantFieldProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function VariantField({ label, value, options, onChange }: VariantFieldProps) {
  const id = useId();
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const dialog = trigger?.closest("dialog");
  const container = dialog ?? trigger?.closest<HTMLElement>(".storefront");
  return (
    <div className="variant-field">
      <label id={`${id}-label`} htmlFor={id}>{label}</label>
      <Select.Root value={value} onValueChange={onChange}>
        <Select.Trigger ref={setTrigger} id={id} aria-labelledby={`${id}-label`} className="variant-trigger">
          <Select.Value />
          <Select.Icon asChild>
            <svg className="variant-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={container}>
          <Select.Content className="variant-menu" position="popper" align="start" sideOffset={5}
            collisionBoundary={dialog ?? undefined} collisionPadding={8} aria-labelledby={`${id}-label`}>
            <Select.Viewport className="variant-options">
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} className="variant-option">
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator aria-hidden="true">✓</Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

export default function VariantSelector({ variants, value, onChange }: Props) {
  const configurations = new Map<string, VariantInfo[]>();
  for (const variant of variants) {
    const label = configurationLabel(variant.ram_gb, variant.storage_gb);
    const group = configurations.get(label);
    if (group) group.push(variant);
    else configurations.set(label, [variant]);
  }

  const config = configurationLabel(value.ram_gb, value.storage_gb);
  const colors = configurations.get(config) ?? [value];
  const selectConfig = (label: string) => {
    const options = configurations.get(label);
    if (options) onChange(options.find((v) => v.color === value.color) ?? preferredVariant(options));
  };

  return (
    <div className="variant-fields">
      {(value.storage_gb || value.ram_gb || configurations.size > 1) ? (
        <VariantField label="Cấu hình" value={config}
          options={Array.from(configurations.keys(), (label) => ({ value: label, label }))}
          onChange={selectConfig} />
      ) : null}
      <VariantField label="Màu sắc" value={String(value.id)}
        options={colors.map((option) => ({
          value: String(option.id),
          label: colors.some((other) => other.id !== option.id && other.color === option.color)
            ? `${option.color} · ${option.sku}` : option.color,
        }))}
        onChange={(id) => {
          const variant = colors.find((option) => option.id === Number(id));
          if (variant) onChange(variant);
        }} />
    </div>
  );
}
