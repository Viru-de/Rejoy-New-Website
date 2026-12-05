import React, { useState } from 'react';
import { PageType, SubsidyInfo } from '../types';
import { SUBSIDY_DATABASE } from '../data/solarData';
import { useCMS } from '../context/CMSContext';
import {
  Award,
  CheckCircle2,
  FileText,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  ArrowRight,
  Sun,
} from 'lucide-react';

interface SubsidyPageProps {
  onNavigate: (page: PageType) => void;
  onOpenQuoteModal: () => void;
}

export const SubsidyPage: React.FC<SubsidyPageProps> = ({ onNavigate, onOpenQuoteModal }) => {
  const { cms } = useCMS();
  const [selectedState, setSelectedState] = useState<string>('Chhattisgarh');

  const subsidyDatabase: Record<string, SubsidyInfo> =
    cms?.subsidies && cms.subsidies.length > 0
      ? cms.subsidies.reduce<Record<string, SubsidyInfo>>((acc, item) => {
          acc[item.stateKey] = {
            state: item.state,
            capacityLimitKw: item.capacityLimitKw,
            subsidyRatePerKw: item.subsidyRatePerKw,
            maxSubsidyAmount: item.maxSubsidyAmount,
            eligibility: item.eligibility,
            documentsRequired: item.documentsRequired,
            processSteps: item.processSteps,
            officialPortalUrl: item.officialPortalUrl,
          };
          return acc;
        }, {})
      : SUBSIDY_DATABASE;

  const stateKeys = Object.keys(subsidyDatabase);
  const activeKey = subsidyDatabase[selectedState] ? selectedState : stateKeys[0] || 'Chhattisgarh';
  const activeInfo = subsidyDatabase[activeKey] || SUBSIDY_DATABASE.Chhattisgarh;

  return (
    <div className="pt-28 pb-16 space-y-12">
      <section className="bg-gradient-to-r from-[#0B132B] via-[#0B4F6C] to-[#0B132B] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <span className="text-xs font-bold uppercase text-[#2ECC71] tracking-widest">
            Government Clean Energy Policies
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-poppins">
            PM Surya Ghar &amp; State Solar Subsidies
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
            Overview of central and Chhattisgarh CREDA rooftop solar subsidies, eligibility criteria, required DISCOM documentation, and application steps.
          </p>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Scheme Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B4F6C] dark:text-[#FDB813]">
              1 kW Residential System
            </span>
            <div className="text-3xl font-black font-poppins text-slate-900 dark:text-white">
              ₹30,000
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Central Financial Assistance (CFA) under PM Surya Ghar Muft Bijli Yojana
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B4F6C] dark:text-[#FDB813]">
              2 kW Residential System
            </span>
            <div className="text-3xl font-black font-poppins text-slate-900 dark:text-white">
              ₹60,000
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Direct bank transfer post CSPDCL net-metering commissioning
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-gradient-to-br from-[#0B4F6C] to-[#0B132B] text-white border border-[#2ECC71]/30 shadow-xl space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2ECC71]">
              3 kW to 10 kW Systems
            </span>
            <div className="text-3xl font-black font-poppins text-[#FDB813]">
              ₹78,000 Max
            </div>
            <p className="text-xs text-slate-300">
              Maximum residential subsidy cap credited directly to beneficiary bank account
            </p>
          </div>
        </div>

        {/* Regional Scheme Details Card */}
        <div className="bg-white dark:bg-[#0B132B] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#2ECC71] to-[#0B4F6C] text-white shadow-md">
                <Award className="w-6 h-6 text-[#FDB813]" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-poppins">
                  {activeInfo.state}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Eligibility requirements, DISCOM paperwork, and commissioning milestones
                </p>
              </div>
            </div>

            {stateKeys.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {stateKeys.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedState(st)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition border ${
                      activeKey === st
                        ? 'bg-[#0B4F6C] text-white border-[#0B4F6C]'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0B4F6C]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Eligibility & Portal Strip */}
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C] dark:text-[#FDB813] block">
                Core Scheme Eligibility
              </span>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {activeInfo.eligibility.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {activeInfo.officialPortalUrl && (
                <a
                  href={activeInfo.officialPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#0B4F6C] font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition"
                >
                  <span>Official Portal</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={onOpenQuoteModal}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#2ECC71] to-emerald-600 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold text-xs uppercase tracking-wider shadow-lg transition flex items-center gap-2"
              >
                <Sun className="w-4 h-4" />
                <span>Apply via Rejoy Solar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Details Grid: Documents & Process */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-poppins flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" />
                Documents Required for Portal Application
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {activeInfo.documentsRequired.map((doc, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-poppins flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2ECC71]" />
                Step-by-Step Application Roadmap
              </h3>
              <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
                {activeInfo.processSteps.map((stepItem, idx) => (
                  <li key={idx} className="leading-relaxed">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{stepItem}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 flex items-start justify-between gap-4 flex-col sm:flex-row sm:items-center text-xs text-amber-900 dark:text-amber-300">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p>
                <strong>Official Policy Note:</strong> Subsidy disbursements are governed by MNRE, PM Surya Ghar, and state DISCOM net-metering norms. Rejoy Solar handles complete portal registration, technical feasibility, and subsidy liaisoning.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calculator')}
              className="px-4 py-2 rounded-xl bg-[#0B4F6C] text-white font-bold text-xs whitespace-nowrap hover:bg-[#0B132B] transition shrink-0"
            >
              Open Solar Savings Calculator
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
