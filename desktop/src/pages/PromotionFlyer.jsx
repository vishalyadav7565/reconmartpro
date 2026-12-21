import React, { useState } from 'react';
import { MapPin, Megaphone, Mail, Phone, Printer, RotateCcw, ShieldCheck } from 'lucide-react';

const defaultContent = {
  headline: 'Your trusted neighborhood pharmacy',
  message: 'Everyday pharmacy essentials, attentive service, and convenient local access.',
  callToAction: 'Visit us today',
};

export default function PromotionFlyer({ storeProfile }) {
  const [content, setContent] = useState(defaultContent);
  const storeName = storeProfile?.store_name || 'Your Medical Store';
  const address = storeProfile?.address || 'Add your store address in Store Profile';
  const phone = storeProfile?.phone || '';
  const email = storeProfile?.email || '';

  const updateContent = (field, value) => {
    setContent((current) => ({ ...current, [field]: value }));
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          body * { visibility: hidden !important; }
          #promotion-flyer-preview, #promotion-flyer-preview * { visibility: visible !important; }
          #promotion-flyer-preview {
            position: absolute !important;
            inset: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            max-width: none !important;
            aspect-ratio: auto !important;
            margin: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Store Promotional Flyer</h1>
            <p className="text-xs text-slate-500 font-medium">Customize and print an A4 advertisement using your store profile.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setContent(defaultContent)}
            className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Reset text
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-500/20"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(280px,0.8fr)_minmax(420px,1fr)] gap-6 items-start">
        <section className="no-print bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="font-extrabold text-sm text-slate-900">Flyer wording</h2>
            <p className="text-xs text-slate-500 mt-1">Store contact and license details come from your saved Store Profile.</p>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Headline
            <input
              value={content.headline}
              maxLength={90}
              onChange={(event) => updateContent('headline', event.target.value)}
              className="mt-1.5 w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Promotional message
            <textarea
              value={content.message}
              maxLength={240}
              rows={4}
              onChange={(event) => updateContent('message', event.target.value)}
              className="mt-1.5 w-full resize-y bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Call to action
            <input
              value={content.callToAction}
              maxLength={60}
              onChange={(event) => updateContent('callToAction', event.target.value)}
              className="mt-1.5 w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
            />
          </label>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
            This is advertising material only—not a prescription, medical advice, or authorization to dispense medicines.
          </div>
        </section>

        <div className="w-full flex justify-center">
          <article
            id="promotion-flyer-preview"
            className="relative w-full max-w-[620px] aspect-[210/297] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl print:rounded-none"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-blue-950 via-blue-800 to-teal-700" />
            <div className="absolute -right-20 top-44 h-72 w-72 rounded-full border-[36px] border-white/10" />
            <div className="absolute -left-20 bottom-28 h-64 w-64 rounded-full border-[30px] border-teal-200/10" />
            <div className="relative flex h-full flex-col p-[8%] text-white">
              <div className="flex items-center gap-4 border-b border-white/20 pb-6">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-blue-800 shadow-lg">
                  <ShieldCheck className="h-9 w-9" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-teal-200">Your local pharmacy</p>
                  <h2 className="mt-1 break-words text-2xl font-black leading-tight">{storeName}</h2>
                  {storeProfile?.tagline && <p className="mt-1 text-xs text-blue-100">{storeProfile.tagline}</p>}
                </div>
              </div>

              <div className="my-auto py-10">
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-teal-200">Pharmacy care, close to home</p>
                <h3 className="mt-5 break-words text-4xl font-black leading-[1.12]">{content.headline || ' '}</h3>
                <p className="mt-6 max-w-md text-base leading-relaxed text-blue-50">{content.message || ' '}</p>
                <div className="mt-9 inline-flex max-w-full rounded-xl bg-teal-300 px-5 py-3 text-sm font-extrabold text-blue-950">
                  {content.callToAction || ' '}
                </div>
              </div>

              <div className="space-y-3 border-t border-white/20 pt-6 text-xs text-blue-50">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-200" />
                  <span>{address}</span>
                </div>
                {phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 shrink-0 text-teal-200" />
                    <span>{phone}</span>
                  </div>
                )}
                {email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-4 w-4 shrink-0 text-teal-200" />
                    <span>{email}</span>
                  </div>
                )}
                {(storeProfile?.dl_number || storeProfile?.gstin) && (
                  <p className="pt-2 text-[10px] text-blue-100">
                    {storeProfile?.dl_number && `Drug License: ${storeProfile.dl_number}`}
                    {storeProfile?.dl_number && storeProfile?.gstin && '  •  '}
                    {storeProfile?.gstin && `GSTIN: ${storeProfile.gstin}`}
                  </p>
                )}
              </div>

              <div className="mt-5 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-center text-[9px] font-bold uppercase tracking-wider text-white">
                Advertisement only • Not a prescription or medical advice
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
