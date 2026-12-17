-- ============================================================================
-- Rejoy Solar Power - MySQL 8.0+ Migration 002: Seed Core CMS & SEO Data
-- Non-destructive & repeatable: uses INSERT IGNORE and WHERE NOT EXISTS guards.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Seed Roles
INSERT IGNORE INTO `roles` (`name`, `label`, `permissions_json`) VALUES
('super_admin', 'Super Admin', '["*"]'),
('editor', 'Editor', '["dashboard:read","pages:write","blogs:write","news:write","about:write","media:write","seo:write"]');

-- 2. Seed Normalized Permissions & Role-Permission Mappings
INSERT IGNORE INTO `admin_permissions` (`permission_key`, `module`, `description`) VALUES
('dashboard:read', 'dashboard', 'View CMS dashboard statistics and activity overview'),
('menus:write', 'menus', 'Manage header navigation links and CTAs'),
('footer:write', 'footer', 'Manage footer columns, links, and badges'),
('pages:write', 'pages', 'Create, edit, publish, and restore website pages'),
('blogs:write', 'blogs', 'Create, schedule, edit, and publish blog articles'),
('news:write', 'news', 'Create, edit, and publish company news updates'),
('about:write', 'about', 'Edit About Us, milestones, leadership team, and certifications'),
('media:write', 'media', 'Upload, replace, organize, and delete CMS media files'),
('seo:write', 'seo', 'Manage page/post SEO metadata and 301 redirects'),
('settings:write', 'settings', 'Update global company settings and contact info'),
('users:write', 'users', 'Create, update, and deactivate admin users and roles'),
('backups:write', 'backups', 'Create, download, restore, and delete CMS database backups');

INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
CROSS JOIN `admin_permissions` p
WHERE r.name = 'super_admin';

INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `admin_permissions` p
  ON p.permission_key IN ('dashboard:read','pages:write','blogs:write','news:write','about:write','media:write','seo:write')
WHERE r.name = 'editor';

-- 3. Seed Header Navigation Menu & Default Items (preserving exact header structure)
INSERT IGNORE INTO `navigation_menus` (`location`, `name`) VALUES
('header', 'Main Header Navigation');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Home', '/', 'home', '_self', 'link', 'default', 1, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Home');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'About Us', '/about', 'about', '_self', 'link', 'default', 2, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'About Us');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Solutions & Services', '/residential', 'residential', '_self', 'dropdown', 'default', 3, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Solutions & Services');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, parent.id, 'Residential Solar', '/residential', 'residential', '_self', 'link', 'default', 1, 1
FROM `navigation_menus` m
JOIN `menu_items` parent ON parent.menu_id = m.id AND parent.parent_id IS NULL AND parent.label = 'Solutions & Services'
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id = parent.id AND mi.label = 'Residential Solar');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, parent.id, 'Commercial Solar', '/commercial', 'commercial', '_self', 'link', 'default', 2, 1
FROM `navigation_menus` m
JOIN `menu_items` parent ON parent.menu_id = m.id AND parent.parent_id IS NULL AND parent.label = 'Solutions & Services'
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id = parent.id AND mi.label = 'Commercial Solar');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, parent.id, 'Industrial Solar', '/industrial', 'industrial', '_self', 'link', 'default', 3, 1
FROM `navigation_menus` m
JOIN `menu_items` parent ON parent.menu_id = m.id AND parent.parent_id IS NULL AND parent.label = 'Solutions & Services'
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id = parent.id AND mi.label = 'Industrial Solar');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, parent.id, 'Solar EPC & Battery', '/solar-epc', 'solar-epc', '_self', 'link', 'default', 4, 1
FROM `navigation_menus` m
JOIN `menu_items` parent ON parent.menu_id = m.id AND parent.parent_id IS NULL AND parent.label = 'Solutions & Services'
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id = parent.id AND mi.label = 'Solar EPC & Battery');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, parent.id, 'PM Surya Ghar Subsidy', '/subsidy', 'subsidy', '_self', 'link', 'default', 5, 1
FROM `navigation_menus` m
JOIN `menu_items` parent ON parent.menu_id = m.id AND parent.parent_id IS NULL AND parent.label = 'Solutions & Services'
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id = parent.id AND mi.label = 'PM Surya Ghar Subsidy');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Solar Calculator', '/calculator', 'calculator', '_self', 'link', 'default', 4, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Solar Calculator');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Projects', '/projects', 'projects', '_self', 'link', 'default', 5, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Projects');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'News', '/news', 'news', '_self', 'link', 'default', 6, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'News');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Contact', '/contact', 'contact', '_self', 'link', 'default', 7, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Contact');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Login', 'https://erp.rejoysolarpower.com/', NULL, '_self', 'cta', 'primary', 8, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Login');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'Call Now', 'tel:+919770577527', NULL, '_self', 'cta', 'outline', 9, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'Call Now');

INSERT INTO `menu_items` (`menu_id`, `parent_id`, `label`, `url`, `page_key`, `target`, `item_type`, `style_variant`, `sort_order`, `is_enabled`)
SELECT m.id, NULL, 'WhatsApp', 'https://wa.me/919770577527?text=Hello%20Rejoy%20Solar!%20I%20would%20like%20a%20free%20solar%20consultation.', NULL, '_blank', 'cta', 'whatsapp', 10, 1
FROM `navigation_menus` m
WHERE m.location = 'header'
  AND NOT EXISTS (SELECT 1 FROM `menu_items` mi WHERE mi.menu_id = m.id AND mi.parent_id IS NULL AND mi.label = 'WhatsApp');

-- 4. Seed Website Settings (company_info, footer_config, about_content)
INSERT IGNORE INTO `website_settings` (`key`, `value_json`) VALUES
('company_info', '{"name":"Rejoy Solar Power","legalName":"Rejoy Solar Power Private Limited","tagline":"Chhattisgarh''s Premier CREDA Approved Solar EPC Company","logoUrl":"https://erp.rejoysolarpower.com/logo-dark.png","faviconUrl":"https://erp.rejoysolarpower.com/logo-dark.png","phone":"+91 97705 77527","phoneSecondary":"+91 97705 77527","whatsapp":"+91 97705 77527","email":"rejoysolarpower@gmail.com","emailSecondary":"support@rejoysolarpower.in","address":"Pragati Nagar, Near Samaira Inn, Risali, Bhilai, Chhattisgarh 490006","city":"Bhilai","state":"Chhattisgarh","pincode":"490006","businessHours":"Monday - Saturday: 9:00 AM – 7:00 PM","contactRecipientEmail":"rejoysolarpower@gmail.com","globalCtaText":"Schedule Free Site Survey","globalCtaUrl":"/contact","socialLinks":{"facebook":"https://www.facebook.com/","instagram":"https://www.instagram.com/","linkedin":"https://www.linkedin.com/","youtube":"https://www.youtube.com/","twitter":"https://x.com/"}}'),
('footer_config', '{"companyIntro":"Empowering residential homes, commercial estates, and megawatt industrial plants with smart solar technology, tier-1 hardware, and 25-year performance security.","footerLogoUrl":"https://erp.rejoysolarpower.com/logo-dark.png","badgeText":"CREDA Approved Solar EPC","isoText":"ISO 9001:2025 Certified Solar EPC","copyrightText":"Rejoy Solar Power. All rights reserved.","privacyLabel":"Privacy Policy","privacyUrl":"/privacy","termsLabel":"Terms & Conditions","termsUrl":"/terms","ctaTitle":"Free Site Assessment","ctaButtonText":"Schedule Free Site Survey","ctaButtonUrl":"/contact","newsletterEnabled":true,"newsletterTitle":"Clean Energy Insights","newsletterDescription":"Subscribe to our monthly newsletter for government subsidy updates, solar tech breakthroughs, and tariff forecasts.","sections":[{"id":"services","title":"Solar Solutions & Services","accentColor":"#FDB813","links":[{"id":"s1","label":"On-Grid Solar System","url":"/residential","pageKey":"residential","target":"_self"},{"id":"s2","label":"Off-Grid Solar System","url":"/solar-epc","pageKey":"solar-epc","target":"_self"},{"id":"s3","label":"Solar Water Heater (ETC/FPC)","url":"/residential","pageKey":"residential","target":"_self"},{"id":"s4","label":"Rooftop Solar Installation","url":"/residential","pageKey":"residential","target":"_self"},{"id":"s5","label":"Commercial Solar Plant","url":"/commercial","pageKey":"commercial","target":"_self"},{"id":"s6","label":"Solar Water Pump (PM KUSUM)","url":"/subsidy","pageKey":"subsidy","target":"_self"},{"id":"s7","label":"Solar Engineers Working & AMC","url":"/solar-epc","pageKey":"solar-epc","target":"_self"}]},{"id":"quick","title":"Quick Navigation & SEO","accentColor":"#2ECC71","links":[{"id":"q1","label":"About Our Company","url":"/about","pageKey":"about","target":"_self"},{"id":"q2","label":"Chhattisgarh City Locations (Bhilai, Raipur, Durg...)","url":"/locations","pageKey":"locations","target":"_self","highlight":true},{"id":"q3","label":"Solar Savings Calculator","url":"/calculator","pageKey":"calculator","target":"_self"},{"id":"q4","label":"Government Subsidy Checker","url":"/subsidy","pageKey":"subsidy","target":"_self"},{"id":"q5","label":"Blog & Clean Energy News","url":"/blog","pageKey":"blog","target":"_self"},{"id":"q6","label":"Company News & Updates","url":"/news","pageKey":"news","target":"_self"},{"id":"q7","label":"HTML Sitemap & Directory","url":"/sitemap","pageKey":"sitemap","target":"_self"},{"id":"q8","label":"AI & LLM Knowledge Base (llms.txt)","url":"/llms","pageKey":"llms","target":"_self"},{"id":"q9","label":"Client Portal & Tracker","url":"https://erp.rejoysolarpower.com/","target":"_blank","highlight":true},{"id":"q10","label":"Privacy Policy & Compliance","url":"/privacy","pageKey":"privacy","target":"_self"},{"id":"q11","label":"Terms & Conditions","url":"/terms","pageKey":"terms","target":"_self"}]}]}'),
('about_content', '{"heroKicker":"Engineering Clean Energy Standards","heroTitle":"About Rejoy Solar Power Private Ltd","heroSubtitle":"A pioneering EPC (Engineering, Procurement, and Construction) company dedicated to transforming the energy landscape with innovative and sustainable solar solutions.","companyIntroTitle":"Transforming Energy for a Greener & Sustainable Future","companyIntroBody":"Rejoy Solar Power Private Ltd is a pioneering EPC (Engineering, Procurement, and Construction) company dedicated to transforming the energy landscape with innovative and sustainable solar solutions. We specialize in solar production, installation services, franchise development, and an extensive range of renewable solar products. Our goal is to make clean, renewable energy accessible and affordable, contributing to a greener and more sustainable future.","storyTitle":"Our Beginnings","storyBody":"With the foundation with our first firm Roy Solar Energy, launched in November 2019, just before the pandemic, we faced challenges of COVID-19, which kept us limited dormant until 2021. Post-pandemic, we regained momentum and began executing projects through outsourcing. As we progressed, the team evolved, and by focusing on an approach, the company became capable of installing over 100 kW of rooftop solar systems per month, ensuring efficient and timely project completion.","missionTitle":"Our Mission","missionBody":"To make clean, renewable energy accessible and affordable across India by delivering zero-defect solar engineering and sustainable solar solutions.","visionTitle":"Our Vision","visionBody":"To accelerate Chhattisgarh and Central India''s clean energy transition with Tier-1 DCR solar installations, reliable BESS storage, and transparent PM Surya Ghar & CREDA execution.","milestones":[{"year":"2019","title":"Foundation in Chhattisgarh","description":"Launched Roy Solar Energy in Bhilai to deliver residential rooftop solar systems."},{"year":"2021","title":"Post-Pandemic EPC Expansion","description":"Scaled engineering teams to deliver over 100 kW monthly rooftop solar installations."},{"year":"2024","title":"CREDA & PM Surya Ghar Empanelment","description":"Registered as an approved EPC vendor processing ₹78,000 residential subsidies & CSPDCL net metering."},{"year":"2026","title":"100+ MW & 5,000+ Installations","description":"Serving residential, commercial & industrial plants across all 33 districts of Chhattisgarh."}],"teamMembers":[{"id":"dir-1","name":"Abhijeet Roy","role":"CEO & MD","experience":"A commerce graduate with an MBA, Abhijeet also completed a 3-month advanced solar energy training at NISE. He plays a key role in shaping the company''s vision and is instrumental in building the company from the ground up, ensuring it remains rooted in innovation and sustainability.","photoUrl":"","defaultAssetKey":"director_abhijeet"},{"id":"dir-2","name":"Jyoti Roy Singh","role":"CFO & HR Manager","experience":"With a B.Com degree and certification as a CMA, Jyoti brings a wealth of financial expertise to the company. She has experience managing accounts at Vivo India''s Raipur branch and is an expert in Tally. Her dedication ensures that the company maintains strong financial health and an efficient operational backbone.","photoUrl":"","defaultAssetKey":"director_jyoti"},{"id":"dir-3","name":"Deepanshu Chandrawanshi","role":"Director","experience":"One of our directors, Deepanshu Chandrawanshi, is a Mechanical Engineer with strong technical expertise and a practical approach to problem-solving. He plays a key role in overseeing project execution and ensuring quality standards are maintained across all installations. His knowledge and leadership contribute significantly to delivering efficient, reliable, and sustainable solar energy solutions.","photoUrl":"","defaultAssetKey":"director_deepanshu"}],"stats":[{"value":"100+ MW","label":"Solar Power Installed","sublabel":"Across Chhattisgarh & Central India"},{"value":"5,000+","label":"Rooftop Solar Systems","sublabel":"Homes, Business & Factories"},{"value":"₹25 Cr+","label":"Annual Electricity Savings","sublabel":"Delivered to CSPDCL Consumers"},{"value":"100%","label":"PM Surya Ghar Subsidy Rate","sublabel":"Direct Bank Transfer Up to ₹78,000"}],"certifications":[{"title":"CREDA Approved Vendor","issuer":"Chhattisgarh State Renewable Energy Dev Agency","description":"Authorized EPC vendor for state & central subsidized solar installations."},{"title":"MNRE & PM Surya Ghar Empaneled","issuer":"Ministry of New & Renewable Energy","description":"National portal registered solar vendor for ₹78,000 residential subsidy."},{"title":"ISO 9001:2025 Certified","issuer":"Quality Management System","description":"Certified engineering, procurement, installation & 24/7 AMC standards."}],"awards":[{"year":"2025","title":"Top Regional Rooftop EPC Performer","description":"Recognized for 1,500+ CSPDCL net-metered residential installations across Bhilai, Durg & Raipur."},{"year":"2024","title":"Excellence in Industrial Solar Commissioning","description":"Delivered sub-3-year ROI megawatt plants for steel and rice mill facilities in Chhattisgarh."}],"mediaGallery":[]}');

-- 5. Seed All 19 System Website Pages + Terms Section + SEO Metadata
INSERT IGNORE INTO `website_pages` (`slug`, `page_key`, `title`, `subtitle`, `hero_kicker`, `status`, `is_system`, `template`, `published_at`) VALUES
('/', 'home', 'Rejoy Solar Power | CREDA Approved Solar EPC Company in Chhattisgarh', 'Chhattisgarh''s leading CREDA-approved rooftop solar, commercial EPC & PM Surya Ghar subsidy partner.', 'Chhattisgarh''s CREDA Approved Solar EPC Provider', 'published', 1, 'standard', NOW()),
('/about', 'about', 'About Rejoy Solar Power Private Ltd', 'Pioneering EPC company transforming Chhattisgarh''s clean energy landscape since 2019.', 'Engineering Clean Energy Standards', 'published', 1, 'standard', NOW()),
('/residential', 'residential', 'Residential Rooftop Solar & Water Heating Solutions', 'Slash home electricity bills by up to 90% with ₹78,000 PM Surya Ghar subsidy.', 'Residential Solar Systems', 'published', 1, 'standard', NOW()),
('/commercial', 'commercial', 'Commercial & Corporate Solar Energy Systems', 'Lower commercial power tariffs and claim 40% accelerated tax depreciation.', 'Commercial Solar EPC', 'published', 1, 'standard', NOW()),
('/industrial', 'industrial', 'Industrial Megawatt Solar EPC Plants', 'High-voltage 11kV/33kV captive solar plants with sub-3-year ROI.', 'Megawatt Industrial Power Plants', 'published', 1, 'standard', NOW()),
('/solar-epc', 'solar-epc', 'Turnkey Solar EPC, BESS Battery & O&M AMC Services', 'End-to-end engineering, procurement, construction, lithium battery storage & 24/7 maintenance.', 'Turnkey Solar EPC & O&M', 'published', 1, 'standard', NOW()),
('/calculator', 'calculator', 'Solar Savings, Net Metering & Bank EMI Calculator', 'Calculate recommended kW capacity, CSPDCL bill savings, PM Surya Ghar subsidy & loan EMI.', 'Interactive Solar ROI Estimator', 'published', 1, 'standard', NOW()),
('/subsidy', 'subsidy', 'PM Surya Ghar & CREDA Solar Subsidy Portal', 'Check direct bank subsidy eligibility up to ₹78,000 in Chhattisgarh.', 'Government Solar Subsidies', 'published', 1, 'standard', NOW()),
('/projects', 'projects', 'Solar Case Studies & Project Portfolio', 'Explore commissioned residential, commercial & industrial solar plants across Chhattisgarh.', '100+ MW Engineering Portfolio', 'published', 1, 'standard', NOW()),
('/gallery', 'gallery', 'Solar Engineering Aerial Drone & Site Gallery', 'High-definition photography of completed rooftop and ground-mounted installations.', 'High-Definition Media Gallery', 'published', 1, 'standard', NOW()),
('/blog', 'blog', 'Solar Technology, Subsidies & Energy Blog', 'Expert insights on PM Surya Ghar subsidies, CSPDCL net metering & solar technology.', 'Clean Energy Knowledge Hub', 'published', 1, 'standard', NOW()),
('/news', 'news', 'Company News, Press Releases & Announcements', 'Latest milestones, subsidy camps, CREDA updates, and project launches from Rejoy Solar Power.', 'Press & Announcements', 'published', 1, 'standard', NOW()),
('/faq', 'faq', 'Solar Energy Questions & Technical Answers', 'Answers on PM Surya Ghar subsidy, CSPDCL net metering, warranties & solar financing.', 'Knowledge Base', 'published', 1, 'standard', NOW()),
('/contact', 'contact', 'Contact Rejoy Solar Power', 'Book a free rooftop site survey in Bhilai, Raipur, Durg, Bilaspur & across Chhattisgarh.', '24/7 Clean Energy Support', 'published', 1, 'standard', NOW()),
('/locations', 'locations', 'Solar Installation Locations Across All 33 Districts of Chhattisgarh', 'Local engineering, CREDA liaisoning & CSPDCL net metering across every district.', 'Chhattisgarh District Coverage', 'published', 1, 'standard', NOW()),
('/privacy', 'privacy', 'Privacy Policy & Data Governance', 'How Rejoy Solar Power collects, protects, and uses customer energy survey data.', 'Data Privacy & Security', 'published', 1, 'standard', NOW()),
('/terms', 'terms', 'Terms & Conditions', 'Engineering service terms, warranty coverage, and subsidy processing guidelines.', 'Legal & Compliance', 'published', 1, 'custom', NOW()),
('/sitemap', 'sitemap', 'HTML Sitemap & Navigation Index', 'Complete directory of Rejoy Solar Power pages, calculators & feeds.', 'Website Structure', 'published', 1, 'standard', NOW()),
('/llms', 'llms', 'AI Search Knowledge Index (llms.txt)', 'Generative Engine Optimization manifest for AI search engines.', 'GEO & AI Index', 'published', 1, 'standard', NOW());

INSERT INTO `page_sections` (`page_id`, `section_type`, `title`, `content_json`, `sort_order`, `is_visible`)
SELECT p.id, 'rich_text', 'Service & EPC Terms',
  '{"bodyHtml":"<h3>1. Solar EPC Engineering & Installation</h3><p>Rejoy Solar Power Private Limited executes residential, commercial, and industrial solar installations in compliance with CREDA, MNRE, and CSPDCL technical guidelines.</p><h3>2. Subsidy & Net Metering Approvals</h3><p>PM Surya Ghar Muft Bijli Yojana subsidy disbursement is subject to National Portal eligibility and verification by DISCOM (CSPDCL) officials. Rejoy Solar Power assists with complete documentation and portal tracking.</p><h3>3. Equipment & Performance Warranties</h3><p>Solar PV modules carry up to 25-year linear performance warranties as per Tier-1 manufacturer terms, and inverters carry standard 5 to 10-year manufacturer warranties.</p>"}',
  1, 1
FROM `website_pages` p
WHERE p.page_key = 'terms'
  AND NOT EXISTS (SELECT 1 FROM `page_sections` ps WHERE ps.page_id = p.id);

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/',
  'Rejoy Solar Power | Best CREDA Approved Solar Rooftop Company in Chhattisgarh (Bhilai, Raipur, Durg)',
  'Rejoy Solar Power is Chhattisgarh''s top CREDA-approved solar EPC company in Risali Bhilai. Get PM Surya Ghar ₹78,000 subsidy, CSPDCL net metering & industrial solar plants.',
  'Rejoy Solar Power, solar company Chhattisgarh, CREDA approved solar vendor, PM Surya Ghar subsidy, Bhilai, Raipur, Durg',
  'https://rejoysolarpower.in/',
  'Rejoy Solar Power | Best CREDA Approved Solar Rooftop Company in Chhattisgarh (Bhilai, Raipur, Durg)',
  'Rejoy Solar Power is Chhattisgarh''s top CREDA-approved solar EPC company in Risali Bhilai. Get PM Surya Ghar ₹78,000 subsidy, CSPDCL net metering & industrial solar plants.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'SolarEnergyContractor', '{}'
FROM `website_pages` p WHERE p.slug = '/';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/about',
  'About Rejoy Solar Power | CREDA Registered Clean Energy Engineers in Chhattisgarh',
  'Learn about Rejoy Solar Power, Chhattisgarh''s trusted solar EPC engineers with 100+ MW installed capacity and CREDA/CSPDCL empanelment.',
  'About Rejoy Solar Power, Abhijeet Roy, Bhilai solar company, CREDA EPC',
  'https://rejoysolarpower.in/about',
  'About Rejoy Solar Power | CREDA Registered Clean Energy Engineers in Chhattisgarh',
  'Learn about Rejoy Solar Power, Chhattisgarh''s trusted solar EPC engineers with 100+ MW installed capacity and CREDA/CSPDCL empanelment.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Organization', '{}'
FROM `website_pages` p WHERE p.slug = '/about';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/residential',
  'Residential Rooftop Solar System in Chhattisgarh | PM Surya Ghar ₹78,000 Subsidy',
  'Slash electricity bills by up to 90% in Chhattisgarh with PM Surya Ghar ₹78,000 direct subsidy, CSPDCL net metering, and Tier-1 bifacial solar panels.',
  'residential solar Chhattisgarh, PM Surya Ghar 78000 subsidy, on-grid solar home Bhilai Raipur',
  'https://rejoysolarpower.in/residential',
  'Residential Rooftop Solar System in Chhattisgarh | PM Surya Ghar ₹78,000 Subsidy',
  'Slash electricity bills by up to 90% in Chhattisgarh with PM Surya Ghar ₹78,000 direct subsidy, CSPDCL net metering, and Tier-1 bifacial solar panels.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Service', '{}'
FROM `website_pages` p WHERE p.slug = '/residential';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/commercial',
  'Commercial Rooftop Solar Panel Installation Chhattisgarh | 40% Depreciation Benefits',
  'Commercial rooftop solar systems for offices, hospitals, and schools in Raipur, Bhilai, and Bilaspur with 40% accelerated tax depreciation.',
  'commercial solar Chhattisgarh, hospital solar Raipur, 40% accelerated depreciation solar',
  'https://rejoysolarpower.in/commercial',
  'Commercial Rooftop Solar Panel Installation Chhattisgarh | 40% Depreciation Benefits',
  'Commercial rooftop solar systems for offices, hospitals, and schools in Raipur, Bhilai, and Bilaspur with 40% accelerated tax depreciation.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Service', '{}'
FROM `website_pages` p WHERE p.slug = '/commercial';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/industrial',
  'Industrial Megawatt Solar EPC Plants Chhattisgarh | Rejoy Solar Power',
  'Turnkey industrial megawatt solar EPC plants in Chhattisgarh for factories, steel plants, and rice mills with sub-3 year ROI.',
  'industrial solar EPC Chhattisgarh, megawatt solar plant Bhilai Korba Raigarh',
  'https://rejoysolarpower.in/industrial',
  'Industrial Megawatt Solar EPC Plants Chhattisgarh | Rejoy Solar Power',
  'Turnkey industrial megawatt solar EPC plants in Chhattisgarh for factories, steel plants, and rice mills with sub-3 year ROI.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Service', '{}'
FROM `website_pages` p WHERE p.slug = '/industrial';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/solar-epc',
  'Turnkey Solar EPC, Battery Storage & O&M Services in Bhilai Raipur Chhattisgarh',
  'Turnkey Engineering, Procurement, Construction, lithium battery energy storage (BESS), and 24/7 AMC maintenance across Chhattisgarh.',
  'solar EPC Chhattisgarh, lithium BESS solar, solar AMC maintenance',
  'https://rejoysolarpower.in/solar-epc',
  'Turnkey Solar EPC, Battery Storage & O&M Services in Bhilai Raipur Chhattisgarh',
  'Turnkey Engineering, Procurement, Construction, lithium battery energy storage (BESS), and 24/7 AMC maintenance across Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Service', '{}'
FROM `website_pages` p WHERE p.slug = '/solar-epc';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/calculator',
  'Solar Calculator Chhattisgarh | Monthly Savings, Net Metering & EMI Estimator',
  'Calculate recommended solar kW size, CSPDCL net metering savings, PM Surya Ghar subsidy, and bank EMI breakdown for Chhattisgarh.',
  'solar calculator Chhattisgarh, CSPDCL bill savings calculator, solar EMI calculator',
  'https://rejoysolarpower.in/calculator',
  'Solar Calculator Chhattisgarh | Monthly Savings, Net Metering & EMI Estimator',
  'Calculate recommended solar kW size, CSPDCL net metering savings, PM Surya Ghar subsidy, and bank EMI breakdown for Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'WebApplication', '{}'
FROM `website_pages` p WHERE p.slug = '/calculator';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/subsidy',
  'PM Surya Ghar & CREDA Solar Subsidy Portal Chhattisgarh | Live Calculator',
  'Check direct PM Surya Ghar Muft Bijli Yojana subsidy eligibility and CREDA application process in Chhattisgarh.',
  'PM Surya Ghar subsidy Chhattisgarh, CREDA subsidy portal, solar subsidy 78000',
  'https://rejoysolarpower.in/subsidy',
  'PM Surya Ghar & CREDA Solar Subsidy Portal Chhattisgarh | Live Calculator',
  'Check direct PM Surya Ghar Muft Bijli Yojana subsidy eligibility and CREDA application process in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Service', '{}'
FROM `website_pages` p WHERE p.slug = '/subsidy';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/projects',
  'Solar Projects & Case Studies in Chhattisgarh | Bhilai Raipur Bilaspur Korba',
  'Explore completed solar rooftop installations in Bhilai, Durg, Raipur, Bilaspur, Korba, and Rajnandgaon.',
  'solar projects Chhattisgarh, solar installations Bhilai Raipur Bilaspur',
  'https://rejoysolarpower.in/projects',
  'Solar Projects & Case Studies in Chhattisgarh | Bhilai Raipur Bilaspur Korba',
  'Explore completed solar rooftop installations in Bhilai, Durg, Raipur, Bilaspur, Korba, and Rajnandgaon.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'CollectionPage', '{}'
FROM `website_pages` p WHERE p.slug = '/projects';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/gallery',
  'Solar Installation Drone Photo Gallery | Rejoy Solar Power Chhattisgarh',
  'High-definition aerial drone photography of completed residential and commercial solar rooftops in Chhattisgarh.',
  'solar installation photos Chhattisgarh, rooftop solar gallery',
  'https://rejoysolarpower.in/gallery',
  'Solar Installation Drone Photo Gallery | Rejoy Solar Power Chhattisgarh',
  'High-definition aerial drone photography of completed residential and commercial solar rooftops in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'ImageGallery', '{}'
FROM `website_pages` p WHERE p.slug = '/gallery';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/blog',
  'Chhattisgarh Clean Energy Blog & 2026 PM Surya Ghar Subsidy Guide',
  'Stay updated with CSPDCL electricity tariffs, CREDA solar policy changes, and PM Surya Ghar application tutorials.',
  'solar blog Chhattisgarh, PM Surya Ghar guide 2026, CSPDCL net metering blog',
  'https://rejoysolarpower.in/blog',
  'Chhattisgarh Clean Energy Blog & 2026 PM Surya Ghar Subsidy Guide',
  'Stay updated with CSPDCL electricity tariffs, CREDA solar policy changes, and PM Surya Ghar application tutorials.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Blog', '{}'
FROM `website_pages` p WHERE p.slug = '/blog';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/news',
  'News & Announcements | Rejoy Solar Power Chhattisgarh',
  'Latest news, CREDA subsidy camps, and clean energy announcements from Rejoy Solar Power Pvt. Ltd. in Chhattisgarh.',
  'Rejoy Solar Power news, Chhattisgarh solar updates, CREDA solar news',
  'https://rejoysolarpower.in/news',
  'News & Announcements | Rejoy Solar Power Chhattisgarh',
  'Latest news, CREDA subsidy camps, and clean energy announcements from Rejoy Solar Power Pvt. Ltd. in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'CollectionPage', '{}'
FROM `website_pages` p WHERE p.slug = '/news';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/faq',
  'Chhattisgarh Solar FAQs, CSPDCL Net Metering & CREDA Approvals',
  'Expert answers on solar cost in Chhattisgarh, CSPDCL net meter approval timeline, and 25-year panel performance warranties.',
  'solar FAQ Chhattisgarh, CSPDCL net metering FAQ, solar panel warranty',
  'https://rejoysolarpower.in/faq',
  'Chhattisgarh Solar FAQs, CSPDCL Net Metering & CREDA Approvals',
  'Expert answers on solar cost in Chhattisgarh, CSPDCL net meter approval timeline, and 25-year panel performance warranties.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'FAQPage', '{}'
FROM `website_pages` p WHERE p.slug = '/faq';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/contact',
  'Contact Rejoy Solar Power Risali Bhilai | Schedule Free Site Visit in Chhattisgarh',
  'Get in touch with Rejoy Solar engineers in Risali Bhilai. Call +91 97705 77527 or book a free site survey anywhere in Chhattisgarh.',
  'contact Rejoy Solar Power, solar company Risali Bhilai phone number',
  'https://rejoysolarpower.in/contact',
  'Contact Rejoy Solar Power Risali Bhilai | Schedule Free Site Visit in Chhattisgarh',
  'Get in touch with Rejoy Solar engineers in Risali Bhilai. Call +91 97705 77527 or book a free site survey anywhere in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'LocalBusiness', '{}'
FROM `website_pages` p WHERE p.slug = '/contact';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/locations',
  'Solar System Installation Locations in Chhattisgarh | Bhilai, Raipur, Durg, Bilaspur, Korba',
  'Explore solar rooftop installation services in Bhilai, Durg, Raipur, Bilaspur, Korba, Rajnandgaon, Jagdalpur, and Raigarh in Chhattisgarh.',
  'solar company Raipur, solar Bhilai, solar Durg, solar Bilaspur, solar Korba',
  'https://rejoysolarpower.in/locations',
  'Solar System Installation Locations in Chhattisgarh | Bhilai, Raipur, Durg, Bilaspur, Korba',
  'Explore solar rooftop installation services in Bhilai, Durg, Raipur, Bilaspur, Korba, Rajnandgaon, Jagdalpur, and Raigarh in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'LocalBusiness', '{}'
FROM `website_pages` p WHERE p.slug = '/locations';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/privacy',
  'Privacy Policy & Data Security | Rejoy Solar Power Chhattisgarh',
  'Privacy policy and data compliance terms for Rejoy Solar Power Pvt. Ltd. Chhattisgarh.',
  'Rejoy Solar Power privacy policy',
  'https://rejoysolarpower.in/privacy',
  'Privacy Policy & Data Security | Rejoy Solar Power Chhattisgarh',
  'Privacy policy and data compliance terms for Rejoy Solar Power Pvt. Ltd. Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'WebPage', '{}'
FROM `website_pages` p WHERE p.slug = '/privacy';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/terms',
  'Terms & Conditions | Rejoy Solar Power Private Limited',
  'Standard service terms, solar EPC warranties, and PM Surya Ghar subsidy terms for Rejoy Solar Power customers.',
  'Rejoy Solar Power terms and conditions, solar EPC warranty terms',
  'https://rejoysolarpower.in/terms',
  'Terms & Conditions | Rejoy Solar Power Private Limited',
  'Standard service terms, solar EPC warranties, and PM Surya Ghar subsidy terms for Rejoy Solar Power customers.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'WebPage', '{}'
FROM `website_pages` p WHERE p.slug = '/terms';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/sitemap',
  'Sitemap & Navigation Index | Rejoy Solar Power Chhattisgarh',
  'Full HTML sitemap and page directory for Rejoy Solar Power Pvt. Ltd., Chhattisgarh.',
  'Rejoy Solar Power sitemap',
  'https://rejoysolarpower.in/sitemap',
  'Sitemap & Navigation Index | Rejoy Solar Power Chhattisgarh',
  'Full HTML sitemap and page directory for Rejoy Solar Power Pvt. Ltd., Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'WebPage', '{}'
FROM `website_pages` p WHERE p.slug = '/sitemap';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'page', p.id, '/llms',
  'AI Search Knowledge Index & Generative Engine Optimization (llms.txt) | Rejoy Solar',
  'Generative Engine Optimization (GEO) knowledge manifest and machine-readable llms.txt specs for AI search engines.',
  'Rejoy Solar llms.txt, Chhattisgarh solar GEO',
  'https://rejoysolarpower.in/llms',
  'AI Search Knowledge Index & Generative Engine Optimization (llms.txt) | Rejoy Solar',
  'Generative Engine Optimization (GEO) knowledge manifest and machine-readable llms.txt specs for AI search engines.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'WebPage', '{}'
FROM `website_pages` p WHERE p.slug = '/llms';

-- 6. Seed Blog Categories & Canonical Tags
INSERT IGNORE INTO `blog_categories` (`name`, `slug`, `description`) VALUES
('Government Policies', 'government-policies', 'PM Surya Ghar, CREDA & CSPDCL solar policy updates'),
('Technology & Innovation', 'technology-innovation', 'Bifacial, TopCon & Mono PERC solar module engineering'),
('Energy Storage', 'energy-storage', 'Lithium LFP battery backup & hybrid inverters');

INSERT IGNORE INTO `blog_tags` (`name`, `slug`) VALUES
('Solar Subsidy', 'solar-subsidy'),
('Net Metering', 'net-metering'),
('PM Surya Ghar', 'pm-surya-ghar'),
('Bifacial Solar', 'bifacial-solar'),
('LFP Battery', 'lfp-battery'),
('Chhattisgarh', 'chhattisgarh'),
('Commercial ROI', 'commercial-roi'),
('Energy Storage', 'energy-storage'),
('Off-Grid Solar', 'off-grid-solar'),
('Tax Credits', 'tax-credits'),
('2026 Solar Guide', '2026-solar-guide');

-- 7. Seed Media Folders & Official Brand Logo Entry
INSERT INTO `media_folders` (`name`, `parent_id`)
SELECT 'General', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `media_folders` WHERE `name` = 'General' AND `parent_id` IS NULL);

INSERT INTO `media_folders` (`name`, `parent_id`)
SELECT 'Solar Projects', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `media_folders` WHERE `name` = 'Solar Projects' AND `parent_id` IS NULL);

INSERT INTO `media_folders` (`name`, `parent_id`)
SELECT 'Directors & Team', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `media_folders` WHERE `name` = 'Directors & Team' AND `parent_id` IS NULL);

INSERT INTO `media_folders` (`name`, `parent_id`)
SELECT 'Blog & News', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `media_folders` WHERE `name` = 'Blog & News' AND `parent_id` IS NULL);

INSERT INTO `media_library` (`folder_id`, `filename`, `original_name`, `mime_type`, `media_type`, `url`, `webp_url`, `file_size`, `width`, `height`, `alt_text`, `title`, `description`)
SELECT f.id, 'logo-dark.png', 'logo-dark.png', 'image/png', 'image', '/logo-dark.png', NULL, 156000, 1600, 644,
  'Rejoy Solar Power Official Logo', 'Rejoy Solar Power Brand Logo', 'Official primary brand logo stored in public directory.'
FROM `media_folders` f
WHERE f.name = 'General'
  AND NOT EXISTS (SELECT 1 FROM `media_library` WHERE `filename` = 'logo-dark.png')
LIMIT 1;

-- 8. Seed Structured Schema & Sitemap Configuration
INSERT IGNORE INTO `schema_settings` (`schema_key`, `schema_type`, `entity_name`, `json_ld`, `is_enabled`) VALUES
('organization', 'Organization', 'Rejoy Solar Power', '{"@context":"https://schema.org","@type":"Organization","name":"Rejoy Solar Power","url":"https://rejoysolarpower.in","logo":"https://erp.rejoysolarpower.com/logo-dark.png","telephone":"+91 97705 77527","email":"rejoysolarpower@gmail.com"}', 1),
('solar_contractor', 'SolarEnergyContractor', 'Rejoy Solar Power', '{"@context":"https://schema.org","@type":"SolarEnergyContractor","name":"Rejoy Solar Power","telephone":"+91 97705 77527","email":"rejoysolarpower@gmail.com","address":{"@type":"PostalAddress","streetAddress":"Pragati Nagar, Near Samaira Inn, Risali, Bhilai, Chhattisgarh 490006","addressLocality":"Bhilai","addressRegion":"Chhattisgarh","postalCode":"490006","addressCountry":"IN"},"geo":{"@type":"GeoCoordinates","latitude":21.1764,"longitude":81.3323},"aggregateRating":{"@type":"AggregateRating","ratingValue":4.9,"reviewCount":1450}}', 1),
('website', 'WebSite', 'Rejoy Solar Power', '{"@context":"https://schema.org","@type":"WebSite","name":"Rejoy Solar Power","url":"https://rejoysolarpower.in"}', 1);

INSERT IGNORE INTO `sitemap_settings` (`setting_key`, `base_url`, `include_pages`, `include_blogs`, `include_news`, `include_locations`, `default_changefreq`, `default_priority`, `excluded_paths_json`) VALUES
('default', 'https://rejoysolarpower.in', 1, 1, 1, 0, 'weekly', 0.8, '["/admin","/api","/uploads"]');

INSERT IGNORE INTO `schema_migrations` (`id`, `notes`)
VALUES ('002_seed_initial_data.sql', 'Seeded RBAC roles/permissions, header menus, global settings, 19 pages, SEO, categories/tags, media & schema/sitemap defaults');
