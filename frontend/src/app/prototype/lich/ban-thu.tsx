"use client";
import { useSearchParams } from "next/navigation";
import { useLich } from "./chung";
import { PrototypeSwitcher } from "./switcher";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { MAU_NGOC, MAU_SAGE, VariantD } from "./variant-d";

const DS: { key: string; ten: string; C: typeof VariantA; mau?: React.CSSProperties }[] = [
  { key: "A", ten: "Bàn duyệt", C: VariantA },
  { key: "B", ten: "Lịch là nền", C: VariantB },
  { key: "C", ten: "Dòng thời gian", C: VariantC },
  { key: "D", ten: "Theo mẫu, sage", C: VariantD, mau: MAU_SAGE },
  { key: "E", ten: "Theo mẫu, xanh ngọc", C: VariantD, mau: MAU_NGOC },
];

export function BanThu() {
  const lich = useLich();
  const dang = (useSearchParams().get("variant") ?? "D").toUpperCase();
  const { C, key, mau } = DS.find((d) => d.key === dang) ?? DS[3];
  return <div style={mau}><C lich={lich} /><PrototypeSwitcher ds={DS} dang={key} lich={lich} /></div>;
}
