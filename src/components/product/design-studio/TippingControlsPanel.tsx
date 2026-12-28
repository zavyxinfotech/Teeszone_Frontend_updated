"use client";

import React from "react";
import { Check, Link2, Sparkles } from "lucide-react";
import type { PublicTippingConfigPayload } from "./canvasUtils";
import type {
  CustomerTippingConfig,
  TippingAreaSetting,
  TippingStyleType,
} from "./tippingRenderer";
import type { TshirtView } from "./canvasUtils";

const FALLBACK_COLORS = [
  { id: 1, color_name: "White", color_code: "#FFFFFF", allow_collar: true, allow_sleeve: true, display_order: 1 },
  { id: 2, color_name: "Black", color_code: "#000000", allow_collar: true, allow_sleeve: true, display_order: 2 },
  { id: 3, color_name: "Red", color_code: "#E31E24", allow_collar: true, allow_sleeve: true, display_order: 3 },
  { id: 4, color_name: "Royal Blue", color_code: "#17479E", allow_collar: true, allow_sleeve: true, display_order: 4 },
  { id: 5, color_name: "Navy Blue", color_code: "#092B5A", allow_collar: true, allow_sleeve: true, display_order: 5 },
  { id: 6, color_name: "Yellow", color_code: "#FFD500", allow_collar: true, allow_sleeve: true, display_order: 6 },
  { id: 7, color_name: "Green", color_code: "#008B65", allow_collar: true, allow_sleeve: true, display_order: 7 },
  { id: 8, color_name: "Grey", color_code: "#808080", allow_collar: true, allow_sleeve: true, display_order: 8 },
];

interface AreaBlockProps {
  title: string;
  subtitle?: string;
  areaKey: "collar" | "left" | "right";
  value: TippingAreaSetting;
  onChange: (next: TippingAreaSetting) => void;
  colors: Array<{ id: number; color_name: string; color_code: string }>;
  singleAllowed: boolean;
  doubleAllowed: boolean;
  allowCustomColor: boolean;
  allowIndependentDoubleColors: boolean;
  allowThickness: boolean;
  allowSpacing: boolean;
  minThickness?: number;
  maxThickness?: number;
  disabledNote?: string | null;
  compact?: boolean;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 190;
}

function TippingAreaBlock({
  title,
  subtitle,
  value,
  onChange,
  colors,
  singleAllowed,
  doubleAllowed,
  allowCustomColor,
  allowIndependentDoubleColors,
  allowThickness,
  allowSpacing,
  minThickness = 2,
  maxThickness = 9,
  disabledNote,
  compact,
}: AreaBlockProps) {
  const activeColorMeta = colors.find(
    (c) => c.color_code.toUpperCase() === value.colorHex.toUpperCase()
  );

  const setStyle = (type: TippingStyleType) => {
    if (type === "single" && !singleAllowed) return;
    if (type === "double" && !doubleAllowed) return;
    onChange({ ...value, type });
  };

  return (
    <div className="rounded-xl border border-gray-200/80 bg-[#FFFCFC] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-gray-800 truncate">{title}</p>
          {subtitle && <p className="text-[10px] text-gray-500 truncate">{subtitle}</p>}
        </div>
        {value.type !== "none" ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-medium text-[#80011F] shrink-0">
            <span
              className="h-2.5 w-2.5 rounded-full border border-black/15"
              style={{ backgroundColor: value.colorHex }}
            />
            {value.type === "double" ? "Double" : "Single"}
          </span>
        ) : (
          <span className="text-[10px] text-gray-400 shrink-0">Off</span>
        )}
      </div>

      {disabledNote ? (
        <p className="text-[10px] text-gray-500 italic">{disabledNote}</p>
      ) : (
        <>
          {/* Mutually Exclusive Tipping Style Buttons */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { key: "none", label: "No Tipping", enabled: true },
                { key: "single", label: "Single", enabled: singleAllowed },
                { key: "double", label: "Double", enabled: doubleAllowed },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={!opt.enabled}
                onClick={() => setStyle(opt.key)}
                className={`rounded-lg border py-1.5 px-1 text-[10px] font-medium transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  value.type === opt.key
                    ? "bg-[#80011F] text-white border-[#80011F] shadow-2xs"
                    : "bg-white text-gray-700 border-gray-200 hover:border-rose-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Colour Swatches & Controls when tipping enabled */}
          {value.type !== "none" && (
            <div className="space-y-2 pt-1 border-t border-gray-100">
              <div className="flex items-center justify-between text-[10px] text-gray-600 gap-1">
                <span>Stripe Colour</span>
                <span className="font-mono text-[#80011F] truncate">
                  {activeColorMeta ? `${activeColorMeta.color_name} · ` : ""}
                  {value.colorHex.toUpperCase()}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {colors.map((c) => {
                  const selected = c.color_code.toUpperCase() === value.colorHex.toUpperCase();
                  return (
                    <button
                      key={`${c.id}-${c.color_code}`}
                      type="button"
                      title={`${c.color_name} (${c.color_code})`}
                      onClick={() =>
                        onChange({
                          ...value,
                          colorHex: c.color_code.toUpperCase(),
                          colorName: c.color_name,
                        })
                      }
                      className={`${
                        compact ? "h-6 w-6" : "h-6 w-6"
                      } rounded-full border transition-transform flex items-center justify-center cursor-pointer ${
                        selected
                          ? "ring-2 ring-[#80011F] ring-offset-1 scale-105 border-black/20"
                          : "border-black/20 hover:scale-105"
                      }`}
                      style={{ backgroundColor: c.color_code }}
                    >
                      {selected && (
                        <Check
                          size={10}
                          className={isLightHex(c.color_code) ? "text-black" : "text-white"}
                        />
                      )}
                    </button>
                  );
                })}

                {allowCustomColor && (
                  <label
                    className="h-6 px-2 rounded-full border border-dashed border-gray-300 bg-white hover:border-[#80011F] inline-flex items-center gap-1 text-[10px] text-gray-700 cursor-pointer"
                    title="Pick custom HEX colour"
                  >
                    <input
                      type="color"
                      value={value.colorHex}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          colorHex: e.target.value.toUpperCase(),
                          colorName: "Custom",
                        })
                      }
                      className="sr-only"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: value.colorHex }}
                    />
                    Custom
                  </label>
                )}
              </div>

              {value.type === "double" && allowIndependentDoubleColors && (
                <div className="space-y-1 pt-1 border-t border-gray-100">
                  <div className="flex items-center justify-between text-[10px] text-gray-600">
                    <span>Second Stripe Colour</span>
                    <span className="font-mono text-gray-700">
                      {(value.secondaryColorHex || value.colorHex).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {colors.map((c) => {
                      const secHex = (value.secondaryColorHex || value.colorHex).toUpperCase();
                      const selected = c.color_code.toUpperCase() === secHex;
                      return (
                        <button
                          key={`sec-${c.id}-${c.color_code}`}
                          type="button"
                          title={`2nd stripe: ${c.color_name} (${c.color_code})`}
                          onClick={() =>
                            onChange({
                              ...value,
                              secondaryColorHex: c.color_code.toUpperCase(),
                            })
                          }
                          className={`h-5 w-5 rounded-full border flex items-center justify-center cursor-pointer ${
                            selected
                              ? "ring-2 ring-[#80011F] ring-offset-1 border-black/20"
                              : "border-black/20"
                          }`}
                          style={{ backgroundColor: c.color_code }}
                        >
                          {selected && (
                            <Check
                              size={9}
                              className={isLightHex(c.color_code) ? "text-black" : "text-white"}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(allowThickness || (value.type === "double" && allowSpacing)) && (
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100">
                  {allowThickness && (
                    <div>
                      <div className="flex justify-between text-[10px] text-gray-600 mb-0.5">
                        <span>Thickness</span>
                        <span className="font-medium">{value.thickness}px</span>
                      </div>
                      <input
                        type="range"
                        min={minThickness}
                        max={maxThickness}
                        step={0.5}
                        value={Math.max(minThickness, Math.min(maxThickness, value.thickness))}
                        onChange={(e) =>
                          onChange({ ...value, thickness: Number(e.target.value) })
                        }
                        className="w-full accent-[#80011F] h-1.5 cursor-pointer"
                      />
                    </div>
                  )}
                  {value.type === "double" && allowSpacing && (
                    <div>
                      <div className="flex justify-between text-[10px] text-gray-600 mb-0.5">
                        <span>Spacing</span>
                        <span className="font-medium">{value.spacing}px</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={16}
                        step={1}
                        value={value.spacing}
                        onChange={(e) =>
                          onChange({ ...value, spacing: Number(e.target.value) })
                        }
                        className="w-full accent-[#80011F] h-1.5 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface TippingControlsPanelProps {
  tippingConfig: CustomerTippingConfig;
  onChange: (next: CustomerTippingConfig) => void;
  publicMeta?: PublicTippingConfigPayload | null;
  activeSide: TshirtView;
  compact?: boolean;
}

export function TippingControlsPanel({
  tippingConfig,
  onChange,
  publicMeta,
  activeSide,
  compact = false,
}: TippingControlsPanelProps) {
  const g = publicMeta?.global;
  const p = publicMeta?.productConfig;

  const globallyEnabled = g ? g.tipping_enabled : true;
  const productEnabled = p ? p.tipping_enabled : true;
  if (!globallyEnabled || !productEnabled) {
    return null;
  }

  const allColors =
    publicMeta?.colors && publicMeta.colors.length > 0 ? publicMeta.colors : FALLBACK_COLORS;
  const collarColors = allColors.filter((c) => c.allow_collar !== false);
  const sleeveColors = allColors.filter((c) => c.allow_sleeve !== false);

  const singleAllowed =
    (g ? g.single_tipping_enabled : true) && (p ? p.single_tipping_enabled : true);
  const doubleAllowed =
    (g ? g.double_tipping_enabled : true) && (p ? p.double_tipping_enabled : true);
  const allowIndependentSleeves = g ? g.allow_independent_sleeves : true;
  const allowIndependentFrontBack = g ? g.allow_independent_front_back : true;
  const allowCustomColor = g ? g.allow_custom_colors : true;
  const allowIndependentDoubleColors = g ? g.allow_independent_double_colors : false;
  const allowThickness = g ? g.allow_customer_thickness : true;
  const allowSpacing = g ? g.allow_customer_spacing : true;
  const minThickness = p?.thickness_min ?? 2;
  const maxThickness = p?.thickness_max ?? 9;

  const collarEnabled = p ? p.collar_tipping_enabled : true;
  const leftSleeveEnabled = p ? p.left_sleeve_tipping_enabled : true;
  const rightSleeveEnabled = p ? p.right_sleeve_tipping_enabled : true;

  const editingBackSeparately = !tippingConfig.syncFrontBack && activeSide === "back" && allowIndependentFrontBack;

  const currentCollar = editingBackSeparately
    ? tippingConfig.backCollar || tippingConfig.collar
    : tippingConfig.collar;
  const currentLeftSleeve = editingBackSeparately
    ? tippingConfig.backLeftSleeve || tippingConfig.leftSleeve
    : tippingConfig.leftSleeve;
  const currentRightSleeve = tippingConfig.syncBothSleeves
    ? currentLeftSleeve
    : editingBackSeparately
      ? tippingConfig.backRightSleeve || tippingConfig.rightSleeve
      : tippingConfig.rightSleeve;

  const updateCollar = (nextCollar: TippingAreaSetting) => {
    if (editingBackSeparately) {
      onChange({ ...tippingConfig, backCollar: nextCollar });
    } else {
      onChange({ ...tippingConfig, collar: nextCollar });
    }
  };

  const updateLeftSleeve = (nextLeft: TippingAreaSetting) => {
    if (editingBackSeparately) {
      onChange({
        ...tippingConfig,
        backLeftSleeve: nextLeft,
        ...(tippingConfig.syncBothSleeves ? { backRightSleeve: { ...nextLeft } } : {}),
      });
    } else {
      onChange({
        ...tippingConfig,
        leftSleeve: nextLeft,
        ...(tippingConfig.syncBothSleeves ? { rightSleeve: { ...nextLeft } } : {}),
      });
    }
  };

  const updateRightSleeve = (nextRight: TippingAreaSetting) => {
    if (editingBackSeparately) {
      onChange({
        ...tippingConfig,
        syncBothSleeves: false,
        backRightSleeve: nextRight,
      });
    } else {
      onChange({
        ...tippingConfig,
        syncBothSleeves: false,
        rightSleeve: nextRight,
      });
    }
  };

  const toggleSyncSleeves = () => {
    const nextSync = !tippingConfig.syncBothSleeves;
    if (nextSync) {
      onChange({
        ...tippingConfig,
        syncBothSleeves: true,
        rightSleeve: { ...tippingConfig.leftSleeve },
        ...(tippingConfig.backLeftSleeve
          ? { backRightSleeve: { ...tippingConfig.backLeftSleeve } }
          : {}),
      });
    } else {
      onChange({
        ...tippingConfig,
        syncBothSleeves: false,
      });
    }
  };

  const toggleSyncFrontBack = () => {
    const nextSync = !tippingConfig.syncFrontBack;
    if (nextSync) {
      onChange({
        ...tippingConfig,
        syncFrontBack: true,
        backCollar: undefined,
        backLeftSleeve: undefined,
        backRightSleeve: undefined,
      });
    } else {
      onChange({
        ...tippingConfig,
        syncFrontBack: false,
        backCollar: tippingConfig.backCollar || { ...tippingConfig.collar },
        backLeftSleeve: tippingConfig.backLeftSleeve || { ...tippingConfig.leftSleeve },
        backRightSleeve: tippingConfig.backRightSleeve || { ...tippingConfig.rightSleeve },
      });
    }
  };

  return (
    <div className="space-y-3 border-t border-rose-100 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-800 uppercase tracking-wider">
          <Sparkles size={12} className="text-[#80011F]" />
          Tipping Customization
        </span>
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-[#80011F]">
          {editingBackSeparately ? "BACK" : tippingConfig.syncFrontBack ? "ALL VIEWS" : "FRONT"}
        </span>
      </div>

      {/* Sync Convenience Toggles */}
      <div className="space-y-1.5">
        {allowIndependentSleeves && (
          <label className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-[11px] text-gray-700 cursor-pointer hover:border-rose-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Link2 size={12} className="text-[#80011F]" />
              Apply Same Style to Both Sleeves
            </span>
            <input
              type="checkbox"
              checked={tippingConfig.syncBothSleeves}
              onChange={toggleSyncSleeves}
              className="h-3.5 w-3.5 accent-[#80011F] cursor-pointer"
            />
          </label>
        )}

        {allowIndependentFrontBack && (
          <label className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-[11px] text-gray-700 cursor-pointer hover:border-rose-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Link2 size={12} className="text-[#80011F]" />
              Apply Same Style to Front &amp; Back
            </span>
            <input
              type="checkbox"
              checked={tippingConfig.syncFrontBack}
              onChange={toggleSyncFrontBack}
              className="h-3.5 w-3.5 accent-[#80011F] cursor-pointer"
            />
          </label>
        )}
      </div>

      {/* Independent Areas */}
      <TippingAreaBlock
        title="Collar Tipping"
        areaKey="collar"
        value={currentCollar}
        onChange={updateCollar}
        colors={collarColors}
        singleAllowed={singleAllowed}
        doubleAllowed={doubleAllowed}
        allowCustomColor={allowCustomColor}
        allowIndependentDoubleColors={allowIndependentDoubleColors}
        allowThickness={allowThickness}
        allowSpacing={allowSpacing}
        minThickness={minThickness}
        maxThickness={maxThickness}
        disabledNote={!collarEnabled ? "Disabled by admin for this product." : null}
        compact={compact}
      />

      <TippingAreaBlock
        title="Left Sleeve Cuff Tipping"
        areaKey="left"
        value={currentLeftSleeve}
        onChange={updateLeftSleeve}
        colors={sleeveColors}
        singleAllowed={singleAllowed}
        doubleAllowed={doubleAllowed}
        allowCustomColor={allowCustomColor}
        allowIndependentDoubleColors={allowIndependentDoubleColors}
        allowThickness={allowThickness}
        allowSpacing={allowSpacing}
        minThickness={minThickness}
        maxThickness={maxThickness}
        disabledNote={!leftSleeveEnabled ? "Disabled by admin for this product." : null}
        compact={compact}
      />

      {allowIndependentSleeves && (
        <TippingAreaBlock
          title="Right Sleeve Cuff Tipping"
          subtitle={
            tippingConfig.syncBothSleeves
              ? "Synced with Left Sleeve (select option to customize independently)"
              : undefined
          }
          areaKey="right"
          value={currentRightSleeve}
          onChange={updateRightSleeve}
          colors={sleeveColors}
          singleAllowed={singleAllowed}
          doubleAllowed={doubleAllowed}
          allowCustomColor={allowCustomColor}
          allowIndependentDoubleColors={allowIndependentDoubleColors}
          allowThickness={allowThickness}
          allowSpacing={allowSpacing}
          minThickness={minThickness}
          maxThickness={maxThickness}
          disabledNote={!rightSleeveEnabled ? "Disabled by admin for this product." : null}
          compact={compact}
        />
      )}
    </div>
  );
}
