'use client';
import { useState, useEffect } from 'react';
import { m } from 'framer-motion';
import Guard from '@/components/Guard';
import { Button, PageActions, PageContainer, PageHero } from '@/components/ui';
import { ChartDataTable, PremiumBarChart, semantic } from '@/components/visualizations';
import { Tag, Gift, Plus, Edit2, Trash2, Copy, Clock, CheckCircle2, Users, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { OfferForm } from '@/components/engagement/OfferForm';
import { errorMessage } from '@/lib/forms/errors';
// The same translation the form uses, so a load failure and a save failure
// speak with one voice rather than two — and so a 5xx body never reaches the
// screen here either.

interface Offer { id:string; name:string; type:'percent'|'flat'|'free'; value:number; code:string; plan:string; validFrom:string; validUntil:string; usageLimit:number; used:number; status:'active'|'expired'|'draft'; }

const KPIS = [
  { label:'Total Offers', key:'total', color:'var(--brand)', icon:<Tag size={18}/>, bg:'var(--brand-soft)' },
  { label:'Active', key:'active', color:'var(--success-text)', icon:<CheckCircle2 size={18}/>, bg:'var(--success-bg)' },
  { label:'Total Used', key:'used', color:'var(--brand)', icon:<Users size={18}/>, bg:'var(--brand-soft)' },
  { label:'Expired', key:'expired', color:'var(--danger-text)', icon:<Clock size={18}/>, bg:'var(--danger-bg)' },
];

const containerVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const itemVariants = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] } } };

const statusTone:{[k:string]:{color:string;bg:string}} = {
  active:{ color:'var(--success-text)', bg:'var(--success-bg)' },
  expired:{ color:'var(--danger-text)', bg:'var(--danger-bg)' },
  draft:{ color:'var(--text-muted)', bg:'var(--bg-subtle)' },
};

export default function OffersPage() { return <Guard role="trainer"><OffersContent/></Guard>; }
function OffersContent() {
  const { toast } = useToast();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState<'all'|'active'|'expired'|'draft'>('all');
  // The record being edited, not a copy of its fields. The form reconstructs
  // its own state from this, so switching from one offer to another cannot
  // leave the previous one's values behind (§11).
  const [editing, setEditing] = useState<Offer | null>(null);
  const [copied, setCopied] = useState('');

  function openNewOfferForm() {
    setEditing(null);
    setShowForm(true);
  }

  function openEditOfferForm(o: Offer) {
    setEditing(o);
    setShowForm(true);
  }

  async function load() {
    setLoading(true); setError(null);
    try { const data = await api.offers.list() as Offer[]; setOffers(Array.isArray(data) ? data : []); }
    catch (err: unknown) { setError(errorMessage(err, 'Failed to load offers')); }
    finally { setLoading(false); }
  }

  // Throws on failure rather than swallowing into a toast: useAppForm maps the
  // thrown ApiError onto the field it belongs to, and a toast that has already
  // faded is not a record of a failed write.
  async function saveOffer(payload: Record<string, unknown>) {
    if (editing) {
      const res = await api.offers.update(editing.id, payload) as { offer?: Offer };
      if (res?.offer) setOffers(p => p.map(o => o.id === editing.id ? res.offer! : o)); else load();
      toast.success('Offer updated');
    } else {
      const res = await api.offers.create(payload) as { offer?: Offer };
      if (res?.offer) setOffers(p => [...p, res.offer!]); else load();
      toast.success('Offer created');
    }
    setEditing(null);
    setShowForm(false);
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this offer? Clients will no longer see it.')) return;
    try { await api.offers.delete(id); setOffers(p => p.filter(x => x.id !== id)); toast.success('Offer deleted'); }
    catch (err: unknown) { toast.error(errorMessage(err, 'Failed to delete offer')); }
  }

  useEffect(() => { load(); }, []);

  const visible = tab==='all' ? offers : offers.filter(o=>o.status===tab);
  const active=offers.filter(o=>o.status==='active').length;
  const totalUsed=offers.reduce((s,o)=>s+o.used,0);

  // Per-offer redemption counts, highest first. The offers endpoint returns
  // every offer (no LIMIT), so these are the full numbers, not a page of them.
  const redemptions = [...offers]
    .sort((a, b) => b.used - a.used)
    .slice(0, 8)
    .map(o => ({ offer: o.name, redemptions: Number(o.used) || 0 }));

  const inp = { width:'100%', border:'1px solid var(--border)', borderRadius:10, padding:'9px 14px', fontSize:13, fontWeight:500, color:'var(--text-primary)', background:'var(--bg-card)', fontFamily:'inherit' } as const;

  return (
    <PageContainer>
      <PageHero
        icon={<Tag size={20} />}
        title="Offers & Promotions"
      />
      <PageActions>
        <Button variant={showForm ? 'secondary' : 'primary'}
          onClick={()=>{ if (showForm) { setShowForm(false); setEditing(null); } else { openNewOfferForm(); } }}
          iconLeft={<Plus size={14} />}>
          {showForm?'Cancel':'New Offer'}
        </Button>
      </PageActions>

      {error && <div style={{ borderRadius:14, padding:'14px 20px', background:'var(--danger-bg)', border:'1px solid var(--danger-border)', color:'var(--danger-text)', fontWeight:600, fontSize:13 }}>{error}</div>}

      {/* ── KPI CARDS ── */}
      <m.div variants={containerVariants} initial="hidden" animate="visible"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {KPIS.map((k,i)=>{
          const vals = [offers.length, active, totalUsed, offers.filter(o=>o.status==='expired').length];
          return (
            <m.div key={k.label} variants={itemVariants}
              style={{ position:'relative', overflow:'hidden', borderRadius:20, padding:'22px 24px', background:k.bg, border:'1px solid var(--border)', boxShadow:'var(--shadow-card)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
                <div style={{ width:36, height:36, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg-card)' }}>{k.icon}</div>
                <span style={{ fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em', color:'var(--text-muted)' }}>{k.label}</span>
              </div>
              <div style={{ fontSize:30, fontWeight:800, color:k.color, lineHeight:1.2, letterSpacing:'-0.02em' }}>{loading ? '—' : vals[i]}</div>
            </m.div>
          );
        })}
      </m.div>

      <PremiumBarChart
        data={offers.length > 0 ? redemptions : []}
        xKey="offer"
        bars={[{ key: 'redemptions', label: 'Redemptions', color: semantic.info }]}
        layout="horizontal"
        showLegend={false}
        title="Redemptions by offer"
        subtitle={offers.length > 8
          ? `Top 8 of ${offers.length} offers · ${totalUsed} redemptions in total`
          : `${totalUsed} redemptions across ${offers.length} offer${offers.length === 1 ? '' : 's'}`}
        height={Math.min(8, redemptions.length) * 44 + 40}
        className="mt-4"
        loading={loading && offers.length === 0}
        error={error && offers.length === 0 ? error : null}
        onRetry={() => { void load(); }}
        emptyTitle="No offers yet"
        emptyDescription="Create an offer to start tracking its redemptions."
        ariaLabel={`Redemptions by offer: ${redemptions.map(r => `${r.offer} ${r.redemptions}`).join(', ') || 'none'}.`}
      />

      <ChartDataTable
        title="Redemptions by offer"
        caption={offers.length > 8
          ? `Top 8 of ${offers.length} offers by redemptions`
          : `Redemptions across ${offers.length} offers`}
        columns={[{ header: 'Offer' }, { header: 'Redemptions' }]}
        rows={redemptions.map((row) => ({ key: row.offer, cells: [row.offer, row.redemptions] }))}
        footer={offers.length > 0 ? ['All offers', totalUsed] : undefined}
        emptyMessage="No offers yet."
        className="mt-4"
      />

      {/* ── CREATE FORM ── */}
      {showForm&&(
        <m.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-[832px]">
          <OfferForm
            // Keyed on the record: React remounts when the edited offer
            // changes, which is the strongest form of the reset contract —
            // there is no previous state left to leak.
            key={editing?.id ?? 'new'}
            editing={editing}
            onSubmit={saveOffer}
            onCancel={()=>{ setShowForm(false); setEditing(null); }}
          />
        </m.div>
      )}

      {/* ── TABS ── */}
      {!loading && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          {(['all','active','expired','draft'] as const).map(t=>{
            const isActive = tab===t;
            return (
              <button key={t} onClick={()=>setTab(t)}
                style={{ padding:'7px 18px', borderRadius:10, border:`1px solid ${isActive?'var(--brand)':'var(--border)'}`, fontSize:12, fontWeight:600, textTransform:'capitalize', cursor:'pointer',
                  background:isActive?'var(--gradient-brand)':'var(--bg-card)', color:isActive?'#fff':'var(--text-secondary)',
                  boxShadow:isActive?'var(--shadow-brand)':'none' }}>
                {t} {t==='all'?`(${offers.length})`:t==='active'?`(${active})`:''}
              </button>
            );
          })}
        </m.div>
      )}

      {/* ── OFFERS GRID ── */}
      {loading ? (
        <div style={{ textAlign:'center', padding:'60px 20px' }}><Loader2 size={32} color="var(--text-muted)" style={{ animation:'spin 1s linear infinite' }} /></div>
      ) : (
        <m.div variants={containerVariants} initial="hidden" animate="visible"
          style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))', gap:14 }}>
          {visible.map(o=>{
            const pct=o.usageLimit>0?(o.used/o.usageLimit)*100:0;
            const tone=statusTone[o.status]||statusTone.draft;
            const sc=tone.color;
            const sb=tone.bg;
            return (
              <m.div key={o.id} variants={itemVariants}
                style={{ borderRadius:20, background:'var(--bg-card)', border:'1px solid var(--border)', boxShadow:'var(--shadow-card)', overflow:'hidden', transition:'all 0.2s ease' }}
                onMouseEnter={e=>{e.currentTarget.style.boxShadow='var(--shadow-card)';e.currentTarget.style.transform='translateY(-2px)';}}
                onMouseLeave={e=>{e.currentTarget.style.boxShadow='var(--shadow-card)';e.currentTarget.style.transform='translateY(0)';}}>
                <div style={{ height:4, background:sc }}/>
                <div style={{ padding:'18px 20px' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontWeight:700, fontSize:15, color:'var(--text-primary)', marginBottom:4 }}>{o.name}</div>
                      <span style={{ fontSize:12, fontWeight:700, padding:'2px 10px', borderRadius:20, background:sb, color:sc, textTransform:'capitalize' }}>{o.status}</span>
                    </div>
                    <div style={{ fontSize:24, fontWeight:900, color:'var(--brand)', marginLeft:12, whiteSpace:'nowrap' }}>
                      {o.type==='percent'?<>{o.value}%</>:o.type==='flat'?<>₹{o.value}</>:<Gift size={18} color="var(--brand)"/>}
                    </div>
                  </div>
                  {o.plan&&<div style={{ fontSize:12, color:'var(--text-muted)', marginBottom:10 }}>📦 {o.plan}</div>}
                  <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--bg-subtle)', borderRadius:10, padding:'8px 14px', marginBottom:12, border:'1px solid var(--border)' }}>
                    <Tag size={13} color="var(--text-muted)"/>
                    <span style={{ fontFamily:'monospace', fontWeight:800, letterSpacing:'1px', fontSize:14, color:'var(--brand)', flex:1 }}>{o.code}</span>
                    <button onClick={()=>{navigator.clipboard.writeText(o.code);setCopied(o.id);setTimeout(()=>setCopied(''),2000);}} title="Copy code"
                      style={{ display:'flex', alignItems:'center', justifyContent:'center', width:44, height:44, borderRadius:8, border:'none', background:'transparent', color:copied===o.id?'var(--success-text)':'var(--text-muted)', cursor:'pointer' }}>
                      {copied===o.id?<CheckCircle2 size={14}/>:<Copy size={14}/>}
                    </button>
                  </div>
                  <div style={{ marginBottom:12 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'var(--text-muted)', marginBottom:5 }}>
                      <span>Used: {o.used}/{o.usageLimit}</span><span>{Math.round(pct)}%</span>
                    </div>
                    <div style={{ height:6, background:'var(--bg-subtle)', borderRadius:999, overflow:'hidden', border:'1px solid var(--border)' }}>
                      <div style={{ height:'100%', background:'var(--gradient-brand)', borderRadius:999, width:`${Math.min(100,pct)}%`, transition:'width 0.3s' }}/>
                    </div>
                  </div>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:12, color:'var(--text-muted)' }}>
                    <span style={{ display:'flex', alignItems:'center', gap:3 }}><Clock size={11}/>{o.validFrom||'—'} → {o.validUntil||'—'}</span>
                    <div style={{ display:'flex', gap:4 }}>
                      <button onClick={()=>openEditOfferForm(o)} aria-label={`Edit ${o.name}`} style={{ display:'flex', alignItems:'center', justifyContent:'center', width:44, height:44, borderRadius:8, border:'1px solid var(--border)', background:'transparent', color:'var(--text-muted)', cursor:'pointer' }}><Edit2 size={12}/></button>
                      <button onClick={()=>handleDelete(o.id)} aria-label={`Delete ${o.name}`} style={{ display:'flex', alignItems:'center', justifyContent:'center', width:44, height:44, borderRadius:8, border:'none', background:'var(--danger-bg)', color:'var(--danger-text)', cursor:'pointer' }}><Trash2 size={12}/></button>
                    </div>
                  </div>
                </div>
              </m.div>
            );
          })}
          {visible.length === 0 && (
            <div style={{ padding:'64px 20px', textAlign:'center', gridColumn:'1/-1', background:'var(--bg-card)', borderRadius:20, border:'1px solid var(--border)' }}>
              <Tag size={40} color="var(--text-muted)" style={{ marginBottom:14 }} />
              <p style={{ fontSize:15, fontWeight:700, color:'var(--text-primary)', margin:0 }}>No offers found</p>
              <p style={{ fontSize:12, color:'var(--text-muted)', marginTop:4 }}>Click "New Offer" to create one.</p>
            </div>
          )}
        </m.div>
      )}
    </PageContainer>
  );
}
