import React, { useEffect } from 'react';
import { PageType } from '../types';
import { COMPANY_DETAILS, FAQ_DATA } from '../data/solarData';
import { useCMS } from '../context/CMSContext';

interface SEOHeadAndSchemaProps {
  currentPage: PageType;
  currentPath?: string;
}

export const SEOHeadAndSchema: React.FC<SEOHeadAndSchemaProps> = ({
  currentPage,
  currentPath = '/',
}) => {
  const { cms } = useCMS();

  useEffect(() => {
    const titleMap: Record<PageType, string> = {
      home: 'Rejoy Solar Power | Best CREDA Approved Solar Rooftop Company in Chhattisgarh (Bhilai, Raipur, Durg)',
      about: 'About Rejoy Solar Power | CREDA Registered Clean Energy Engineers in Chhattisgarh',
      residential: 'Residential Rooftop Solar System in Chhattisgarh | PM Surya Ghar ₹78,000 Subsidy',
      commercial: 'Commercial Rooftop Solar Panel Installation Chhattisgarh | 40% Depreciation Benefits',
      industrial: 'Industrial Megawatt Solar EPC Plants Chhattisgarh | Rejoy Solar Power',
      'solar-epc': 'Turnkey Solar EPC, Battery Storage & O&M Services in Bhilai Raipur Chhattisgarh',
      calculator: 'Solar Calculator Chhattisgarh | Monthly Savings, Net Metering & EMI Estimator',
      subsidy: 'PM Surya Ghar & CREDA Solar Subsidy Portal Chhattisgarh | Live Calculator',
      projects: 'Solar Projects & Case Studies in Chhattisgarh | Bhilai Raipur Bilaspur Korba',
      gallery: 'Solar Installation Drone Photo Gallery | Rejoy Solar Power Chhattisgarh',
      blog: 'Chhattisgarh Clean Energy Blog & 2026 PM Surya Ghar Subsidy Guide',
      news: 'News & Announcements | Rejoy Solar Power Chhattisgarh',
      faq: 'Chhattisgarh Solar FAQs, CSPDCL Net Metering & CREDA Approvals',
      contact: 'Contact Rejoy Solar Power Risali Bhilai | Schedule Free Site Visit in Chhattisgarh',
      privacy: 'Privacy Policy & Data Security | Rejoy Solar Power Chhattisgarh',
      terms: 'Terms & Conditions | Rejoy Solar Power Private Limited',
      locations: 'Solar System Installation Locations in Chhattisgarh | Bhilai, Raipur, Durg, Bilaspur, Korba',
      sitemap: 'Sitemap & Navigation Index | Rejoy Solar Power Chhattisgarh',
      llms: 'AI Search Knowledge Index & Generative Engine Optimization (llms.txt) | Rejoy Solar',
    };

    const descMap: Record<PageType, string> = {
      home: 'Rejoy Solar Power is Chhattisgarh’s top CREDA-approved solar EPC company in Risali Bhilai. We deliver PM Surya Ghar rooftop solar, commercial installations, and megawatt solar plants across Bhilai, Durg, Raipur, Bilaspur, Korba, and Rajnandgaon.',
      about: 'Learn about Rejoy Solar Power, Chhattisgarh’s trusted solar EPC engineers with 250+ MW installed projects and CREDA/CSPDCL empanelment.',
      residential: 'Slash electricity bills by up to 90% in Chhattisgarh with PM Surya Ghar ₹78,000 direct subsidy, CSPDCL net metering, and Tier-1 bifacial solar panels.',
      commercial: 'Commercial rooftop solar systems for offices, hospitals, and schools in Raipur, Bhilai, and Bilaspur with 40% accelerated tax depreciation.',
      industrial: 'Turnkey industrial megawatt solar EPC plants in Chhattisgarh for factories, steel plants, and cold storage with sub-3 year ROI.',
      'solar-epc': 'Turnkey Engineering, Procurement, Construction, lithium battery energy storage (BESS), and 24/7 AMC maintenance across Chhattisgarh.',
      calculator: 'Calculate recommended solar kW size, CSPDCL net metering savings, PM Surya Ghar subsidy, and bank EMI breakdown for Chhattisgarh.',
      subsidy: 'Check direct PM Surya Ghar Muft Bijli Yojana subsidy eligibility and CREDA application process in Chhattisgarh.',
      projects: 'Explore completed solar rooftop installations in Bhilai, Durg, Raipur, Bilaspur, Korba, and Rajnandgaon.',
      gallery: 'High-definition aerial drone photography of completed residential and commercial solar rooftops in Chhattisgarh.',
      blog: 'Stay updated with CSPDCL electricity tariffs, CREDA solar policy changes, and PM Surya Ghar application tutorials.',
      news: 'Latest company milestones, CREDA subsidy camps, and clean energy announcements across Chhattisgarh.',
      faq: 'Expert answers on solar cost in Chhattisgarh, CSPDCL net meter approval timeline, and 25-year panel performance warranties.',
      contact: `Get in touch with Rejoy Solar engineers in Risali Bhilai. Call ${COMPANY_DETAILS.phone} or book a free site survey anywhere in Chhattisgarh.`,
      privacy: 'Privacy policy and data compliance terms for Rejoy Solar Power Pvt. Ltd. Chhattisgarh.',
      terms: 'Service terms, solar EPC warranties, and PM Surya Ghar subsidy guidelines for Rejoy Solar Power customers.',
      locations: 'Explore solar rooftop installation services in Bhilai, Durg, Raipur, Bilaspur, Korba, Rajnandgaon, Jagdalpur, and Raigarh in Chhattisgarh.',
      sitemap: 'Full HTML sitemap and page directory for Rejoy Solar Power Pvt. Ltd., Chhattisgarh.',
      llms: 'Generative Engine Optimization (GEO) knowledge manifest and machine-readable llms.txt specs for AI search engines.',
    };

    const normPath = currentPath === '' ? '/' : currentPath.toLowerCase();
    const matchedCmsSeo =
      cms?.seoList?.find((s) => s.slug.toLowerCase() === normPath) ||
      cms?.pages?.find((p) => p.pageKey === currentPage)?.seo;

    const title = matchedCmsSeo?.seoTitle || titleMap[currentPage] || titleMap.home;
    const description = matchedCmsSeo?.metaDescription || descMap[currentPage] || descMap.home;
    const keywords = matchedCmsSeo?.focusKeywords;
    const canonical = matchedCmsSeo?.canonicalUrl;
    const robots = matchedCmsSeo?.robots || 'index, follow';

    document.title = title;

    const updateMeta = (selector: string, content?: string) => {
      if (!content) return;
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    updateMeta('meta[name="description"]', description);
    updateMeta('meta[name="keywords"]', keywords);
    updateMeta('meta[name="robots"]', robots);
    updateMeta('meta[property="og:title"]', matchedCmsSeo?.ogTitle || title);
    updateMeta('meta[property="og:description"]', matchedCmsSeo?.ogDescription || description);
    updateMeta('meta[property="og:image"]', matchedCmsSeo?.ogImage);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl && canonical) {
      canonicalEl.setAttribute('href', canonical);
    }
  }, [currentPage, currentPath, cms]);

  const settings = cms?.settings;
  const companyDetails = cms?.companyDetails;
  const faqData = cms?.faqs && cms.faqs.length > 0 ? cms.faqs : FAQ_DATA;
  const companyName = settings?.name || companyDetails?.name || COMPANY_DETAILS.name;
  const logoUrl = settings?.logoUrl || 'https://erp.rejoysolarpower.com/logo-dark.png';
  const phone = settings?.phone || companyDetails?.phone || COMPANY_DETAILS.phone;
  const email = settings?.email || companyDetails?.email || COMPANY_DETAILS.email;
  const address = settings?.address || companyDetails?.address || COMPANY_DETAILS.address;
  const city = settings?.city || companyDetails?.city || COMPANY_DETAILS.city;
  const state = settings?.state || companyDetails?.state || COMPANY_DETAILS.state;
  const pincode = settings?.pincode || companyDetails?.pincode || COMPANY_DETAILS.pincode;

  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: companyName,
    url: 'https://rejoysolarpower.in',
    logo: logoUrl,
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: phone,
      contactType: 'customer service',
      areaServed: ['Chhattisgarh', 'India'],
      availableLanguage: ['English', 'Hindi'],
    },
  };

  const solarContractorSchema = {
    '@context': 'https://schema.org',
    '@type': 'SolarEnergyContractor',
    name: companyName,
    image: logoUrl,
    telephone: phone,
    email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: address,
      addressLocality: city,
      addressRegion: state,
      postalCode: pincode,
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 21.1764,
      longitude: 81.3323,
    },
    areaServed: [
      'Bhilai',
      'Durg',
      'Raipur',
      'Bilaspur',
      'Korba',
      'Rajnandgaon',
      'Jagdalpur',
      'Raigarh',
      'Ambikapur',
      'Dhamtari',
      'Mahasamund',
      'Chhattisgarh',
    ],
    priceRange: '₹₹₹',
    openingHours: 'Mo-Sa 09:30-19:30',
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: companyDetails?.rating ?? COMPANY_DETAILS.rating,
      reviewCount: companyDetails?.reviewsCount ?? COMPANY_DETAILS.reviewsCount,
    },
  };

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: companyName,
    url: 'https://rejoysolarpower.in',
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://rejoysolarpower.in/sitemap?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqData.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://rejoysolarpower.in/',
      },
      ...(currentPath && currentPath !== '/'
        ? [
            {
              '@type': 'ListItem',
              position: 2,
              name: currentPage.toUpperCase(),
              item: `https://rejoysolarpower.in${currentPath}`,
            },
          ]
        : []),
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify([organizationSchema, solarContractorSchema, websiteSchema, faqSchema, breadcrumbSchema]),
      }}
    />
  );
};
