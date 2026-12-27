"use client";
import { useState } from "react";

export function annualPricing(price: string) {
  const cents = Math.round(Number(price.replace(/\./g, "").replace(",", ".")) * 100);
  const monthly = Math.round(cents * 0.8);
  return { monthly, total: monthly * 12, savings: cents * 12 - monthly * 12 };
}
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PlanPricing({price, trial = false}: {price:string; trial?:boolean}) {
  const [annual, setAnnual] = useState(false);
  const values = annualPricing(price);
  if (trial) return <div style={{padding:"12px 0",marginBottom:12}}><strong style={{fontSize:30,color:"var(--crm-ink, #0f172a)"}}>Grátis</strong><span style={{color:"var(--crm-muted, #64748b)"}}> por 7 dias</span><p style={{fontSize:12,color:"var(--crm-muted, #64748b)"}}>Sem cobrança anual e sem cartão de crédito.</p></div>;
  return <div style={{marginBottom:16}}>
    <div role="group" aria-label="Comparar valores mensal e anual" style={{display:"flex",gap:4,padding:4,border:"1px solid var(--crm-border, #e2e8f0)",background:"var(--crm-card-soft, #f8fafc)",borderRadius:10,marginBottom:16}}>
      {[false,true].map(value=><button key={String(value)} type="button" aria-pressed={annual===value} onClick={()=>setAnnual(value)} style={{flex:1,padding:"9px 6px",border:0,borderRadius:7,cursor:"pointer",fontWeight:700,color:annual===value?"#ffffff":"var(--crm-muted, #64748b)",background:annual===value?"linear-gradient(135deg,#7c3aed,#6d28d9)":"transparent"}}>{value?"Anual −20%":"Mensal"}</button>)}
    </div>
    <div><strong style={{fontSize:30,color:"var(--crm-ink, #0f172a)"}}>{annual ? money(values.monthly) : `R$ ${price}`}</strong><span style={{fontSize:13,color:"var(--crm-muted, #64748b)"}}>/mês</span></div>
    {annual ? <>
      <p style={{fontSize:13,color:"var(--crm-ink-2, #334155)",margin:"10px 0 6px"}}>Pagamento único de <strong>{money(values.total)}</strong> por 12 meses.</p>
      <p style={{fontSize:12,color:"var(--crm-success, #047857)",fontWeight:600,margin:"6px 0"}}>Economia de {money(values.savings)} por ano.</p>
      <p style={{fontSize:12,color:"var(--crm-muted, #64748b)",lineHeight:1.5}}>A franquia de respostas da IA renova mensalmente. O valor por mês é equivalente; a cobrança é anual.</p>
    </> : <p style={{fontSize:12,color:"var(--crm-muted, #64748b)",margin:"10px 0"}}>Cobrança mensal. Compare com o pagamento anual acima.</p>}
  </div>;
}
