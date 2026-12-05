import React, { useState } from 'react';
import { PageType } from '../types';
import { COMPANY_DETAILS } from '../data/solarData';
import { RejoyLogo } from './RejoyLogo';
import { useCMS } from '../context/CMSContext';
import type { FooterLinkItem } from '../types/cms';
import {
  Mail,
  Phone,
  MapPin,
  Send,
  ShieldCheck,
  CheckCircle,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

interface FooterProps {
  onNavigate: (page: PageType) => void;
  onNavigatePath?: (path: string) => void;
  onOpenQuoteModal: () => void;
  onOpenGeoModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  onNavigatePath,
  onOpenQuoteModal,
  onOpenGeoModal,
}) => {
  const { cms } = useCMS();
  const [emailInput, setEmailInput] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [subscribeError, setSubscribeError] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    setSubscribeError('');
    setSubscribed(false);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Newsletter Subscriber',
          email: emailInput.trim(),
          phone: 'N/A',
          city: 'Chhattisgarh',
          serviceType: 'Newsletter',
          propertyType: 'Residential',
          message: 'Subscribed via footer newsletter form',
          source: 'footer_newsletter',
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(`API server error (${res.status}, ${contentType || 'non-JSON response'}).`);
      }
      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `Subscription failed (${res.status}).`);
      }
      setSubscribed(true);
      setEmailInput('');
      setTimeout(() => setSubscribed(false), 5000);
    } catch (err: any) {
      setSubscribeError(err?.message || 'Unable to subscribe right now.');
    }
  };

  const handleNav = (page: PageType) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLinkClick = (link: FooterLinkItem) => {
    const url = link.url || '/';
    if (/^https?:\/\//i.test(url) || url.startsWith('tel:') || url.startsWith('mailto:')) {
      window.open(url, link.target || '_blank', 'noopener,noreferrer');
      return;
    }
    if (onNavigatePath) {
      onNavigatePath(url);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (link.pageKey) {
      handleNav(link.pageKey as PageType);
    }
  };

  const settings = cms?.settings;
  const footer = cms?.footer;

  const companyName = settings?.name || COMPANY_DETAILS.name;
  const companyCity = settings?.city || COMPANY_DETAILS.city;
  const companyAddress = settings?.address || COMPANY_DETAILS.address;
  const companyPhone = settings?.phone || COMPANY_DETAILS.phone;
  const companyPhoneRaw = (settings?.phone || COMPANY_DETAILS.phoneRaw).replace(/[^\d+]/g, '');
  const companyEmail = settings?.email || COMPANY_DETAILS.email;

  const sections = footer?.sections || [
    {
      id: 'services',
      title: 'Solar Solutions & Services',
      accentColor: '#FDB813',
      links: [
        { id: 's1', label: 'On-Grid Solar System', url: '/residential', pageKey: 'residential' },
        { id: 's2', label: 'Off-Grid Solar System', url: '/solar-epc', pageKey: 'solar-epc' },
        { id: 's3', label: 'Solar Water Heater (ETC/FPC)', url: '/residential', pageKey: 'residential' },
        { id: 's4', label: 'Rooftop Solar Installation', url: '/residential', pageKey: 'residential' },
        { id: 's5', label: 'Commercial Solar Plant', url: '/commercial', pageKey: 'commercial' },
        { id: 's6', label: 'Solar Water Pump (PM KUSUM)', url: '/subsidy', pageKey: 'subsidy' },
        { id: 's7', label: 'Solar Engineers Working & AMC', url: '/solar-epc', pageKey: 'solar-epc' },
      ],
    },
    {
      id: 'quick',
      title: 'Quick Navigation & SEO',
      accentColor: '#2ECC71',
      links: [
        { id: 'q1', label: 'About Our Company', url: '/about', pageKey: 'about' },
        { id: 'q2', label: 'Chhattisgarh City Locations (Bhilai, Raipur, Durg...)', url: '/locations', pageKey: 'locations', highlight: true },
        { id: 'q3', label: 'Solar Savings Calculator', url: '/calculator', pageKey: 'calculator' },
        { id: 'q4', label: 'Government Subsidy Checker', url: '/subsidy', pageKey: 'subsidy' },
        { id: 'q5', label: 'Blog & Clean Energy News', url: '/blog', pageKey: 'blog' },
        { id: 'q6', label: 'Company News & Updates', url: '/news', pageKey: 'news' },
        { id: 'q7', label: 'HTML Sitemap & Directory', url: '/sitemap', pageKey: 'sitemap' },
        { id: 'q8', label: 'AI & LLM Knowledge Base (llms.txt)', url: '/llms', pageKey: 'llms' },
        { id: 'q9', label: 'Client Portal & Tracker', url: 'https://erp.rejoysolarpower.com/', target: '_blank', highlight: true },
        { id: 'q10', label: 'Privacy Policy & Compliance', url: '/privacy', pageKey: 'privacy' },
      ],
    },
  ];

  const socialEntries = settings?.socialLinks
    ? Object.entries(settings.socialLinks).filter(([, href]) => href && href !== 'https://www.facebook.com/' && href !== 'https://www.instagram.com/' && href !== 'https://www.linkedin.com/' && href !== 'https://www.youtube.com/' && href !== 'https://x.com/')
    : [];

  return (
    <footer className="bg-[#0B132B] text-slate-300 pt-16 pb-8 border-t border-slate-800 relative overflow-hidden">
      {/* Decorative ambient gradient light */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-[#0B4F6C]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-[#FDB813]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-slate-800">
          {/* Column 1: Company Profile */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="inline-block bg-white p-3 sm:p-3.5 rounded-2xl shadow-md border border-slate-100 max-w-[260px]">
                <RejoyLogo
                  variant="dark"
                  srcOverride={footer?.footerLogoUrl || settings?.logoUrl}
                  className="h-11 sm:h-12 w-auto"
                />
              </div>
              <div className="pt-1 flex items-center gap-2">
                <span className="px-2 py-0.5 text-[9px] font-black uppercase bg-[#2ECC71]/20 text-[#2ECC71] border border-[#2ECC71]/40 rounded-full inline-block">
                  {footer?.badgeText || 'CREDA Approved Solar EPC'}
                </span>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {companyCity}, CG
                </span>
              </div>
            </div>

            <p className="text-sm text-slate-400 leading-relaxed">
              {footer?.companyIntro ||
                'Empowering residential homes, commercial estates, and megawatt industrial plants with smart solar technology, tier-1 hardware, and 25-year performance security.'}
            </p>

            <div className="space-y-2 text-xs text-slate-400 pt-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#FDB813] shrink-0 mt-0.5" />
                <span>{companyAddress}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#2ECC71] shrink-0" />
                <a href={`tel:${companyPhoneRaw}`} className="hover:text-white transition">
                  {companyPhone}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                <a href={`mailto:${companyEmail}`} className="hover:text-white transition">
                  {companyEmail}
                </a>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>{footer?.isoText || 'ISO 9001:2025 Certified Solar EPC'}</span>
            </div>

            {socialEntries.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {socialEntries.map(([network, href]) => (
                  <a
                    key={network}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] uppercase font-bold text-slate-400 hover:text-[#FDB813] transition"
                  >
                    {network}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Dynamic Footer Columns (Columns 2 & 3 by default) */}
          {sections.slice(0, 2).map((col) => (
            <div key={col.id} className="space-y-4">
              <h4
                className="text-sm font-bold text-white uppercase tracking-wider font-poppins border-l-2 pl-2.5"
                style={{ borderColor: col.accentColor || '#FDB813' }}
              >
                {col.title}
              </h4>
              <ul className="space-y-2 text-xs text-slate-400">
                {col.links.map((link) => {
                  const isExternal = /^https?:\/\//i.test(link.url);
                  if (isExternal) {
                    return (
                      <li key={link.id}>
                        <a
                          href={link.url}
                          target={link.target || '_blank'}
                          rel="noopener noreferrer"
                          className={`hover:text-[#FDB813] transition flex items-center gap-1.5 ${
                            link.highlight ? 'text-sky-300 font-semibold' : ''
                          }`}
                        >
                          <span>{link.label}</span>
                          <ExternalLink className="w-3 h-3 text-sky-400" />
                        </a>
                      </li>
                    );
                  }
                  return (
                    <li key={link.id}>
                      <button
                        onClick={() => handleLinkClick(link)}
                        className={`hover:text-[#FDB813] transition text-left ${
                          link.highlight ? 'font-bold text-emerald-400' : ''
                        }`}
                      >
                        {link.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {/* Column 4: Newsletter & AI Indexing */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider font-poppins border-l-2 border-sky-400 pl-2.5">
              {footer?.newsletterTitle || 'Clean Energy Insights'}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {footer?.newsletterDescription ||
                'Subscribe to our monthly newsletter for government subsidy updates, solar tech breakthroughs, and tariff forecasts.'}
            </p>

            {(footer?.newsletterEnabled ?? true) && (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <div className="relative">
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Enter your work email"
                    required
                    className="w-full pl-3 pr-10 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#FDB813] transition"
                  />
                  <button
                    type="submit"
                    className="absolute right-1 top-1 bottom-1 px-3 rounded-lg bg-[#0B4F6C] hover:bg-[#083c53] text-white flex items-center justify-center transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
                {subscribed && (
                  <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Thank you for subscribing!
                  </p>
                )}
                {subscribeError && (
                  <p className="text-[11px] text-red-400">
                    {subscribeError}
                  </p>
                )}
              </form>
            )}

            <div className="pt-3 space-y-2">
              <button
                onClick={onOpenQuoteModal}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FDB813] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs uppercase tracking-wider shadow-md transition"
              >
                {footer?.ctaButtonText || 'Schedule Free Site Survey'}
              </button>

              <button
                onClick={onOpenGeoModal}
                className="w-full py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-400 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3 h-3 text-[#FDB813]" />
                <span>GEO & AI Engine Indexing Data</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Footer Credits */}
        <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} {footer?.copyrightText || `${companyName}. All rights reserved.`}
          </p>

          <p className="text-slate-400 font-medium text-center">
            Designed & Developed by{' '}
            <a
              href="https://klyiatechnology.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FDB813] hover:text-amber-300 font-bold tracking-wide transition underline-offset-2 hover:underline"
            >
              {COMPANY_DETAILS.developedBy}
            </a>
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button onClick={() => handleNav('privacy')} className="hover:text-slate-300 transition">
              {footer?.privacyLabel || 'Privacy Policy'}
            </button>
            <span>•</span>
            <button onClick={() => handleNav('terms')} className="hover:text-slate-300 transition">
              {footer?.termsLabel || 'Terms & Conditions'}
            </button>
            <span>•</span>
            <button onClick={() => handleNav('sitemap')} className="hover:text-slate-300 transition">
              HTML Sitemap
            </button>
            <span>•</span>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-slate-300 transition flex items-center gap-1">
              sitemap.xml
              <ExternalLink className="w-3 h-3" />
            </a>
            <span>•</span>
            <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="hover:text-slate-300 transition flex items-center gap-1">
              llms.txt
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
