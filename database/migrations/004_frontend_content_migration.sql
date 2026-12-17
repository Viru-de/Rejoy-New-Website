-- ============================================================================
-- Rejoy Solar Power - MySQL 8.0+ Migration 004: Complete Frontend Content Data
-- Migrates static content from src/data/solarData.ts & src/pages/LocationsPage.tsx
-- into normalized MySQL tables without altering original copy, numbers, or order.
-- Safe & repeatable: uses INSERT IGNORE and conditional SELECT WHERE NOT EXISTS.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Company Details (src/data/solarData.ts -> COMPANY_DETAILS)
INSERT IGNORE INTO `company_details` (
  `detail_key`, `name`, `legal_name`, `description`, `phone`, `phone_raw`, `whatsapp_raw`,
  `email`, `email_secondary`, `address`, `city`, `state`, `pincode`, `developed_by`,
  `erp_url`, `rating`, `reviews_count`
) VALUES (
  'primary',
  'Rejoy Solar Power',
  'Rejoy Solar Power Private Limited',
  'Rejoy Solar Power Private Ltd is a pioneering EPC (Engineering, Procurement, and Construction) company dedicated to transforming the energy landscape with innovative and sustainable solar solutions. We specialize in solar production, installation services, franchise development, and an extensive range of renewable solar products. Our goal is to make clean, renewable energy accessible and affordable, contributing to a greener and more sustainable future.',
  '+91 97705 77527',
  '+919770577527',
  '919770577527',
  'rejoysolarpower@gmail.com',
  'support@rejoysolarpower.in',
  'Pragati Nagar, Near Samaira Inn, Risali, Bhilai, Chhattisgarh 490006',
  'Bhilai',
  'Chhattisgarh',
  '490006',
  'Klyia Technology Pvt. Ltd.',
  'https://erp.rejoysolarpower.com/',
  4.9,
  1450
);

-- 2. Company Statistics (src/data/solarData.ts -> COMPANY_STATS)
INSERT IGNORE INTO `company_statistics` (`stat_key`, `value_text`, `label`, `sublabel`, `sort_order`, `is_active`) VALUES
('installed_mw', '100+ MW', 'Solar Power Installed', 'Across Chhattisgarh & Central India', 1, 1),
('rooftop_systems', '5,000+', 'Rooftop Solar Systems', 'Homes, Business & Factories', 2, 1),
('annual_savings', '₹25 Cr+', 'Annual Electricity Savings', 'Delivered to CSPDCL Consumers', 3, 1),
('subsidy_rate', '100%', 'PM Surya Ghar Subsidy Rate', 'Direct Bank Transfer Up to ₹78,000', 4, 1);

-- 3. Hero Slides (src/data/solarData.ts -> HERO_SLIDES)
INSERT IGNORE INTO `hero_slides` (
  `slide_key`, `title`, `subtitle`, `description`, `video_url`, `image_url`, `asset_key`,
  `cta_text`, `cta_page`, `target_page`, `sort_order`, `is_active`
) VALUES
(
  'res-cg',
  'PM Surya Ghar Muft Bijli Yojana in Chhattisgarh',
  'Get up to ₹78,000 Direct Bank Subsidy on Rooftop Solar by CREDA Approved Rejoy Solar.',
  'Slash your CSPDCL monthly electricity bill to zero! Complete turnkey setup with DCR Tier-1 Mono PERC panels, bi-directional net metering, and 25-year warranty.',
  'https://assets.mixkit.co/videos/preview/mixkit-technician-installing-solar-panels-on-a-roof-41584-large.mp4',
  '',
  'hero_residential',
  'Claim ₹78,000 Subsidy',
  'residential',
  'residential',
  1,
  1
),
(
  'com-cg',
  'Commercial & Industrial Solar EPC in Raipur & Durg',
  'Reduce operational electricity costs by up to 80% with 40% Accelerated Depreciation tax benefits.',
  'Empowering steel mills, rice mills, hospitals, schools, and commercial hubs across Raipur, Bhilai, Bilaspur, and Korba with custom solar plants.',
  'https://assets.mixkit.co/videos/preview/mixkit-solar-panels-on-the-roof-of-a-house-41582-large.mp4',
  '',
  'hero_commercial',
  'Explore Commercial Solar',
  'commercial',
  'commercial',
  2,
  1
),
(
  'ind-cg',
  'Megawatt Industrial Solar & CREDA On-Grid Turnkey Projects',
  'Heavy-duty rooftop and ground-mounted solar power plants with SCADA fiber telemetry.',
  'Full EPC execution from CREDA approval, CSPDCL net metering sanction, high-voltage transformer setup to lifetime maintenance.',
  'https://assets.mixkit.co/videos/preview/mixkit-close-up-of-a-man-working-with-solar-panels-41583-large.mp4',
  '',
  'hero_industrial',
  'Explore Industrial EPC',
  'industrial',
  'industrial',
  3,
  1
);

-- 4. Solar Services Catalog (src/data/solarData.ts -> SERVICES_LIST, exact order 1..8)
INSERT IGNORE INTO `services` (
  `service_key`, `title`, `short_desc`, `detailed_desc`, `image_url`, `asset_key`,
  `target_page`, `badge`, `features_json`, `tech_specs_json`, `sort_order`, `is_active`
) VALUES
(
  'rooftop-installation',
  'Rooftop Solar Installation',
  'Turnkey residential and building rooftop solar engineering with up to ₹78,000 direct bank subsidy under PM Surya Ghar Yojana.',
  'Complete turnkey rooftop solar PV engineering including shadow analysis, heavy-duty hot-dip galvanized mounting structures, CSPDCL bi-directional net metering sanction, and Tier-1 DCR monocrystalline panels.',
  '',
  'rooftop_install',
  'residential',
  'PM Surya Ghar Approved',
  '["Up to ₹78,000 Direct Central Govt Subsidy","Zero Monthly CSPDCL Electricity Bills","25-Year Linear Power Output Warranty","Bi-Directional Net-Metering Approval","0% Interest Easy Bank EMI Finance Options"]',
  '[{"label":"System Capacity","value":"1kW to 10kW+ Rooftop PV"},{"label":"Panel Tech","value":"TopCon / Mono PERC Bifacial DCR"},{"label":"Inverter Rating","value":"IP65 On-Grid Smart MPPT Inverter"},{"label":"Subsidy Portal","value":"PM Surya Ghar Direct Credit"}]',
  1,
  1
),
(
  'commercial-plant',
  'Commercial Solar Plant',
  'High-efficiency solar power plants for commercial complexes, offices, schools, and hospitals to slash power bills by up to 80%.',
  'Custom industrial & commercial roof-mounted solar power plants with 40% accelerated tax depreciation, sub-3 year capital ROI payback, remote SCADA cloud monitoring, and zero operational interruption.',
  '',
  'commercial_plant',
  'commercial',
  '40% Tax Benefit',
  '["40% Accelerated Depreciation Tax Benefits","Sub-3 Year Capital Investment ROI","Zero Operational Interruption Installation","CSPDCL Commercial Net Metering Sanction","Real-Time Smart SCADA Cloud Telemetry"]',
  '[{"label":"Capacity Range","value":"10kW to 500kW+ Commercial"},{"label":"Monitored Metrics","value":"Hourly kWh, Performance Ratio, PR %"},{"label":"Protection","value":"DC Isolator, SPD, Lightning Arrester"},{"label":"Payback Period","value":"2.5 to 3.2 Years"}]',
  2,
  1
),
(
  'solar-water-pump',
  'Solar Water Pump',
  'CREDA & PM KUSUM approved high-capacity solar agricultural & industrial water pumping systems for uninterrupted irrigation.',
  'Eco-friendly solar powered water pumps engineered for agricultural farms, poultry farms, rural estates, and industrial facilities. Operates off-grid without diesel or high electricity tariffs.',
  '',
  'solar_water_pump',
  'subsidy',
  'PM KUSUM Subsidy Approved',
  '["Up to 60%-90% PM KUSUM Govt Subsidy","3HP to 10HP Submersible & Surface Pumps","Zero Diesel Fuel & Zero Grid Running Cost","MPPT Controller with Dry Run Protection","Weatherproof Heavy-Duty IP65 VFD Drive"]',
  '[{"label":"Pump Capacities","value":"3 HP, 5 HP, 7.5 HP & 10 HP"},{"label":"Motor Type","value":"AC/DC High-Head Submersible"},{"label":"Control Drive","value":"MPPT Solar Variable Frequency Drive"},{"label":"Discharge Output","value":"Up to 250,000 Liters / Day"}]',
  3,
  1
),
(
  'solar-engineers-work',
  'Solar Engineers Working',
  'CREDA empaneled site engineers executing 3D shadow CAD modeling, structural safety audits, and 24/7 AMC maintenance.',
  'Expert team of CREDA-certified solar engineers handling technical site feasibility, high-voltage transformer interconnection, thermal infrared drone inspections, earthing grid testing, and round-the-clock AMC maintenance.',
  '',
  'solar_engineers',
  'solar-epc',
  'CREDA Certified Engineers',
  '["CREDA & MNRE Certified Site Engineers","3D Shadow Analysis & CAD Roof Modeling","Structural Load & Electrical Safety Audit","Infrared Thermal Drone Panel Scanning","24/7 Mobile App Telemetry & Rapid AMC"]',
  '[{"label":"Engineering Certs","value":"CREDA, MNRE & ISO 9001:2025"},{"label":"Site Audit","value":"3D Laser Survey & Structural Load Test"},{"label":"Maintenance","value":"24/7 On-Call Support & Annual AMC"},{"label":"Earthing Grid","value":"Chemical Gel Earthing < 1 Ohm"}]',
  4,
  1
),
(
  'residential-panels',
  'Residential Rooftop Panels',
  'Tier-1 ALMM & DCR approved high-wattage monocrystalline solar panels engineered for maximum cell efficiency and durability.',
  'Premium DCR-compliant monocrystalline PV modules engineered with multi-busbar cell technology, anti-reflective tempered glass, and anodized aluminum frames designed for 25+ years of intense weather resistance.',
  '',
  'residential_panels',
  'residential',
  'Tier-1 ALMM / DCR Grade',
  '["Tier-1 DCR Approved Monocrystalline Modules","22.5%+ Ultra-High Cell Efficiency Rating","Anti-Reflective & Hail-Resistant Tempered Glass","Superior Low-Light & High-Temp Performance","25-Year Linear Power Output Guarantee"]',
  '[{"label":"Wattage Range","value":"540W to 670W Mono PERC / N-Type"},{"label":"Cell Efficiency","value":"22.5% to 23.2% Module Efficiency"},{"label":"Certifications","value":"BIS, IEC 61215, ALMM Listed"},{"label":"Wind Resistance","value":"Tested for 150 km/h Storm Winds"}]',
  5,
  1
),
(
  'solar-water-heater',
  'Solar Water Heater',
  'Evacuated Tube Collector (ETC) & Flat Plate Collector (FPC) solar water heating systems for 24/7 hot water in homes, hotels, and industrial facilities.',
  'High-grade stainless steel solar thermal water heaters with food-grade inner tanks and high-vacuum borosilicate glass tubes. Delivers up to 80°C hot water with zero electricity consumption and maximum heat retention during winter.',
  '',
  'solar_water_heater',
  'residential',
  'Zero Electricity Cost',
  '["Zero Electricity Running Cost for Daily Hot Water","Triple-Layer Borosilicate Vacuum Glass Tubes (ETC)","SUS-304 Food-Grade Stainless Steel Inner Tank","High-Density PUF Insulation for 24-Hour Heat Retention","Hard Water & Corrosion Resistant Anti-Scaling Coating"]',
  '[{"label":"Capacity Range","value":"100 LPD to 5,000+ LPD Industrial"},{"label":"Collector Tech","value":"Triple Target Vacuum Tube (ETC) / FPC"},{"label":"Max Temperature","value":"60°C to 80°C Hot Water Output"},{"label":"Tank Material","value":"SUS-304 L Grade Stainless Steel"}]',
  6,
  1
),
(
  'ongrid-solar-system',
  'On-Grid Solar System',
  'Utility grid-connected solar power plant with CSPDCL bi-directional net metering to feed excess power into grid and reduce electric bills by 90%.',
  'High-performance grid-tied solar PV system engineered with smart string inverters and net-metering. Automatically exports surplus daytime electricity to the CSPDCL power grid, earning energy credits and eliminating high slab tariffs.',
  '',
  'ongrid_solar',
  'residential',
  'Net Metering Approved',
  '["Bi-Directional CSPDCL Net-Metering Integration","Up to ₹78,000 PM Surya Ghar Govt Subsidy Eligible","Zero Battery Maintenance & Fastest ROI Payback","IP65 MPPT String Inverters with Mobile App Telemetry","25-Year Linear Power Output Warranty"]',
  '[{"label":"Capacity Range","value":"1kW to 500kW+ On-Grid PV"},{"label":"Grid Sync","value":"Single Phase / 3-Phase 415V CSPDCL Grid"},{"label":"Inverter Efficiency","value":"98.6% Conversion Efficiency"},{"label":"Payback Period","value":"2.5 to 3.5 Years ROI"}]',
  7,
  1
),
(
  'offgrid-solar-system',
  'Off-Grid Solar System',
  'Standalone battery-backed solar system for 24/7 power backup in remote homes, farms, and areas with frequent power outages.',
  'Self-sustaining solar power infrastructure paired with lithium-ion (LiFePO4) or heavy-duty tubular battery banks. Provides 100% uninterrupted electricity independence without relying on the utility grid during blackouts.',
  '',
  'offgrid_solar',
  'solar-epc',
  '24/7 Uninterrupted Backup',
  '["100% Power Independence from Utility Grid Blackouts","Long-Life LiFePO4 Lithium / C10 Tubular Battery Storage","Smart Pure Sine Wave Hybrid Solar Inverter (PCU)","Automatic Mains / Generator AC Transfer Switch","Heavy-Duty Surge Protection & Short-Circuit Safety"]',
  '[{"label":"System Capacity","value":"2kW to 30kW Off-Grid Setup"},{"label":"Battery Storage","value":"Lithium LiFePO4 / C10 Tubular Bank"},{"label":"Inverter Type","value":"Pure Sine Wave Hybrid MPPT PCU"},{"label":"Backup Duration","value":"6 Hours to 24+ Hours Full Load"}]',
  8,
  1
);

-- 5. Leadership Team Members (src/data/solarData.ts -> TEAM_MEMBERS)
INSERT IGNORE INTO `team_members` (`member_key`, `name`, `role`, `experience`, `photo_url`, `asset_key`, `sort_order`, `is_active`) VALUES
(
  'dir-1',
  'Abhijeet Roy',
  'CEO & MD',
  'A commerce graduate with an MBA, Abhijeet also completed a 3-month advanced solar energy training at NISE. He plays a key role in shaping the company''s vision and is instrumental in building the company from the ground up, ensuring it remains rooted in innovation and sustainability.',
  '',
  'director_abhijeet',
  1,
  1
),
(
  'dir-2',
  'Jyoti Roy Singh',
  'CFO & HR Manager',
  'With a B.Com degree and certification as a CMA, Jyoti brings a wealth of financial expertise to the company. She has experience managing accounts at Vivo India''s Raipur branch and is an expert in Tally. Her dedication ensures that the company maintains strong financial health and an efficient operational backbone.',
  '',
  'director_jyoti',
  2,
  1
),
(
  'dir-3',
  'Deepanshu Chandrawanshi',
  'Director',
  'One of our directors, Deepanshu Chandrawanshi, is a Mechanical Engineer with strong technical expertise and a practical approach to problem-solving. He plays a key role in overseeing project execution and ensuring quality standards are maintained across all installations. His knowledge and leadership contribute significantly to delivering efficient, reliable, and sustainable solar energy solutions.',
  '',
  'director_deepanshu',
  3,
  1
);

-- 6. Company Milestones
INSERT IGNORE INTO `company_milestones` (`milestone_key`, `year_label`, `title`, `description`, `sort_order`, `is_active`) VALUES
('ms-2019', '2019', 'Foundation in Chhattisgarh', 'Launched Roy Solar Energy in Bhilai to deliver residential rooftop solar systems.', 1, 1),
('ms-2021', '2021', 'Post-Pandemic EPC Expansion', 'Scaled engineering teams to deliver over 100 kW monthly rooftop solar installations.', 2, 1),
('ms-2024', '2024', 'CREDA & PM Surya Ghar Empanelment', 'Registered as an approved EPC vendor processing ₹78,000 residential subsidies & CSPDCL net metering.', 3, 1),
('ms-2026', '2026', '100+ MW & 5,000+ Installations', 'Serving residential, commercial & industrial plants across all 33 districts of Chhattisgarh.', 4, 1);

-- 7. Commissioned Solar Projects (src/data/solarData.ts -> PROJECTS_DATA)
INSERT IGNORE INTO `projects` (
  `project_key`, `title`, `category`, `capacity_kw`, `location`, `description`, `image_url`, `asset_key`,
  `completion_year`, `co2_saved_annual_tons`, `annual_savings`, `payback_period`, `client_name`,
  `highlights_json`, `sort_order`, `is_active`
) VALUES
(
  'p1',
  'Shree Krishna Residence',
  'Residential',
  5,
  'VIP Estate, GE Road, Raipur, CG',
  '5kW On-Grid Rooftop Solar System under PM Surya Ghar Yojana, eliminating 95% of CSPDCL electricity bill.',
  '',
  'hero_residential',
  '2025',
  6.20,
  '₹58,000 / yr',
  '2.8 Years',
  'Rajesh Agarwal',
  '["540W DCR Mono PERC Panels","₹78,000 Govt Subsidy Credit","CSPDCL Bi-directional Net Meter"]',
  1,
  1
),
(
  'p2',
  'Bhilai Steel Fabrication Unit',
  'Commercial',
  250,
  'Industrial Area, Bhilai, CG',
  '250kW commercial rooftop solar plant with 40% accelerated tax depreciation for heavy industrial fabrication.',
  '',
  'hero_commercial',
  '2025',
  310.00,
  '₹22,50,000 / yr',
  '2.5 Years',
  'Bhilai Engineering Works',
  '["High-Strength Structural Mounting","40% Tax Depreciation Saved","SCADA Realtime Data Logger"]',
  2,
  1
),
(
  'p3',
  'Mahanadi Rice Mill & Solvent Plant',
  'Industrial',
  1200,
  'Chakarbhatha, Bilaspur, CG',
  '1.2 MW high-voltage connected solar power project powering continuous rice milling machinery.',
  '',
  'hero_industrial',
  '2024',
  1450.00,
  '₹1.10 Crore / yr',
  '2.6 Years',
  'Mahanadi Agri Products Ltd.',
  '["11kV Transformer Interconnect","CREDA Sanctioned Plant","Sub-3 Year Full ROI"]',
  3,
  1
),
(
  'p4',
  'Central Chhattisgarh Public School',
  'Commercial',
  100,
  'Transport Nagar, Korba, CG',
  '100kW educational institute solar rooftop project providing 100% clean power for classrooms and labs.',
  '',
  'hero_industrial',
  '2024',
  120.00,
  '₹9,20,000 / yr',
  '2.9 Years',
  'Korba Educational Trust',
  '["Zero Noise Operations","Student Educational Dashboard","100% Green Campus"]',
  4,
  1
);

-- 8. FAQs (src/data/solarData.ts -> FAQ_DATA)
INSERT IGNORE INTO `faqs` (`faq_key`, `category`, `question`, `answer`, `sort_order`, `is_active`) VALUES
(
  'faq-1',
  'PM Surya Ghar Scheme',
  'How much government subsidy do I get under PM Surya Ghar Yojana in Chhattisgarh?',
  'Under the PM Surya Ghar Muft Bijli Yojana in Chhattisgarh: 1 kW gets ₹30,000 subsidy; 2 kW gets ₹60,000 subsidy; and 3 kW to 10 kW systems receive the maximum subsidy of ₹78,000. Rejoy Solar processes all PM Surya Ghar portal paperwork and CREDA approvals for you.',
  1,
  1
),
(
  'faq-2',
  'Costs & Savings',
  'How much can I save on my CSPDCL electricity bill with Rejoy Solar?',
  'A 3kW rooftop solar system in Chhattisgarh produces approximately 360-400 units of clean electricity per month. At average CSPDCL tariffs (~₹6 to ₹7.5 per unit), you save between ₹2,500 and ₹3,500 every month, recovering your investment in under 3 years.',
  2,
  1
),
(
  'faq-3',
  'CSPDCL Net Metering',
  'What is net metering and how does CSPDCL approval work?',
  'CSPDCL Net Metering allows excess solar power produced during daytime to be exported to the Chhattisgarh state electricity grid. At night, you draw power from the grid. CSPDCL adjusts exported units against consumed units in your monthly bill. Rejoy Solar handles 100% of the CSPDCL net meter application and meter installation.',
  3,
  1
),
(
  'faq-4',
  'Installation & CREDA',
  'Is Rejoy Solar Power an approved CREDA vendor in Chhattisgarh?',
  'Yes! Rejoy Solar Power Private Limited is an empaneled and registered solar EPC vendor under CREDA (Chhattisgarh State Renewable Energy Development Agency) and the National PM Surya Ghar portal.',
  4,
  1
),
(
  'faq-5',
  'Solar Loans & EMI',
  'Can I get a solar loan to finance my rooftop system?',
  'Yes! Nationalized banks like State Bank of India (SBI Surya Ghar Loan), Canara Bank, and Bank of Baroda offer solar loans at collateral-free low interest rates (~7% to 8.5% p.a.) with tenure up to 7 years. The monthly EMI is often lower than your monthly electricity savings!',
  5,
  1
);

-- 9. Government Subsidy Database (src/data/solarData.ts -> SUBSIDY_DATABASE)
INSERT IGNORE INTO `solar_subsidy_data` (
  `state_key`, `state_label`, `capacity_limit_kw`, `subsidy_rate_per_kw`, `max_subsidy_amount`,
  `eligibility_json`, `documents_required_json`, `process_steps_json`, `official_portal_url`, `sort_order`, `is_active`
) VALUES
(
  'Chhattisgarh',
  'Chhattisgarh (PM Surya Ghar & CREDA)',
  10,
  26000,
  78000,
  '["Residential House Owner in Chhattisgarh","CSPDCL Electricity Connection Holder","Rooftop Ownership or Consent"]',
  '["CSPDCL Recent Electricity Bill","Aadhaar Card of Consumer","Bank Passbook / Cancelled Cheque","Rooftop Photo & Land Proof"]',
  '["Register on PM Surya Ghar Portal","Select Rejoy Solar Power as Empaneled Vendor","Site Technical Survey & CSPDCL Net Meter Approval","Installation of Tier-1 DCR Panels","Commissioning & Direct Bank Transfer of ₹78,000"]',
  'https://pmsuryaghar.gov.in',
  1,
  1
),
(
  'India',
  'India (National PM Surya Ghar Scheme)',
  3,
  26000,
  78000,
  '["Residential House Owner","DISCOM Electricity Connection in Name","Grid-tied Rooftop Installation"]',
  '["Aadhaar Card","Recent Electricity Bill","Bank Passbook / Cancelled Cheque","Rooftop Photo"]',
  '["Register on PM Surya Ghar National Portal","Choose Rejoy Solar Power as Certified Vendor","Engineering Inspection & Installation","Net Metering Commissioning","Direct Bank Transfer of ₹78,000"]',
  'https://pmsuryaghar.gov.in',
  2,
  1
);

-- 10. All 34 Chhattisgarh Locations & Districts (src/pages/LocationsPage.tsx -> CHHATTISGARH_CITIES)
INSERT IGNORE INTO `district_locations` (
  `city_key`, `name`, `district`, `solar_radiation`, `avg_sun_hours`, `installations_count`,
  `mw_capacity`, `discom_office`, `creda_office`, `popular_areas_json`, `description`,
  `subsidy_highlights`, `sort_order`, `is_active`
) VALUES
('bhilai', 'Bhilai', 'Durg', '5.6 kWh/m²/day', '300+ days/year', '850+ Homes & Commercial', '42+ MW Installed', 'CSPDCL Bhilai City Division, Sector 1 & Risali', 'CREDA District Office, Civil Lines, Durg', '["Risali","Smriti Nagar","Nehru Nagar","Civic Center","Sector 1-10","Junwani","Hudco","Kumhari"]', 'Bhilai is Rejoy Solar Power Headquarters. As the industrial steel hub of Chhattisgarh, Bhilai offers ideal solar irradiance for rooftop residential and large-scale industrial captive power plants.', 'Full PM Surya Ghar subsidy up to ₹78,000 with CREDA fast-track net metering sanction in 15 days.', 1, 1),
('raipur', 'Raipur', 'Raipur', '5.8 kWh/m²/day', '310 days/year', '1,200+ Projects', '68+ MW Installed', 'CSPDCL Head Office, Daganiya & Raipur City West/East', 'CREDA Head Office, VIP Road, Raipur', '["VIP Road","Telibandha","Shankar Nagar","Naya Raipur (Atal Nagar)","Gudhiyari","Tatibandh","Bhanpuri","Devendra Nagar"]', 'Capital city of Chhattisgarh with heavy commercial electricity usage. Rejoy Solar delivers rooftop systems for corporate towers, shopping malls, hospitals, and luxury residential villas in Naya Raipur.', 'Immediate CSPDCL bi-directional net meter sync with zero-upfront EMI solar options.', 2, 1),
('durg', 'Durg', 'Durg', '5.5 kWh/m²/day', '298 days/year', '520+ Projects', '28+ MW Installed', 'CSPDCL Durg Circle, Station Road', 'CREDA Durg Office, Collectorate Premises', '["Padmanabhpur","Durg City","Ganj Para","Pulgaon","Borsi","Utai Road"]', 'Historical district center with high residential density and agricultural solar requirements. Our Durg teams handle domestic rooftop and solar pump installations.', 'Special CREDA rural & urban rooftop incentive processing with complete paperwork support.', 3, 1),
('bilaspur', 'Bilaspur', 'Bilaspur', '5.7 kWh/m²/day', '305 days/year', '410+ Projects', '35+ MW Installed', 'CSPDCL Bilaspur Division, Vyapar Vihar', 'CREDA Bilaspur Office, Old High Court Road', '["Vyapar Vihar","Link Road","Mangla","Rajendra Nagar","Sirgitti Industrial Area","Tifra","Torwa"]', 'Major railway and industrial hub in North Chhattisgarh. Rejoy Solar powers Sirgitti industrial plants and residential colonies across Bilaspur.', '40% Accelerated Tax Depreciation benefits for commercial establishments in Sirgitti & Tifra.', 4, 1),
('korba', 'Korba', 'Korba', '5.4 kWh/m²/day', '290 days/year', '310+ Projects', '45+ MW Installed', 'CSPDCL Korba Division, CSEB Colony', 'CREDA Korba Office, Collectorate Annexe', '["Transport Nagar","NTPC Township","BALCO Nagar","CSEB Colony","Katghora","Pali"]', 'Power Capital of Chhattisgarh. Businesses in Korba transition to captive solar generation to cut energy costs and meet corporate sustainability ESG targets.', 'Heavy-duty industrial solar EPC with customized anti-dust & coal-ash resistant module coatings.', 5, 1),
('rajnandgaon', 'Rajnandgaon', 'Rajnandgaon', '5.6 kWh/m²/day', '300 days/year', '280+ Projects', '22+ MW Installed', 'CSPDCL Rajnandgaon Division, G.T. Road', 'CREDA District Office, Rajnandgaon', '["G.T. Road","Industrial Area","Dongargarh Road","Kaurinbhatha","Lakholi"]', 'Key agricultural and rice-milling center. Rejoy Solar provides high-efficiency solar EPC for agro-processing units, cold storage, and residential complexes.', 'Integrated agricultural solar pumps & rooftop solar combinations under PM-KUSUM & PM Surya Ghar.', 6, 1),
('jagdalpur', 'Jagdalpur', 'Bastar', '5.9 kWh/m²/day', '315 days/year', '190+ Projects', '18+ MW Installed', 'CSPDCL Jagdalpur Division, Dharampura', 'CREDA Bastar Division, Collectorate Campus', '["Geedam Road","Dharampura","Maharani Ward","Kumrawand","Nagarnar"]', 'Primary commercial hub of South Chhattisgarh (Bastar region). High solar peak hours enable maximum daily kWh yield per panel.', 'Off-grid hybrid solar with lithium battery backup for uninterrupted power in Bastar region.', 7, 1),
('raigarh', 'Raigarh', 'Raigarh', '5.6 kWh/m²/day', '295 days/year', '240+ Projects', '50+ MW Installed', 'CSPDCL Raigarh Division, Dhimrapur', 'CREDA Raigarh Office, TV Tower Road', '["Dhimrapur","Jindal Industrial Park","Boirdad","Kirodimal Nagar","Gharghoda"]', 'Industrial heavyweights and steel mills in Raigarh rely on Rejoy Solar for megawatt-scale rooftop and ground-mounted solar installations.', 'Sub-3 year ROI with 40% accelerated tax depreciation for Raigarh steel & power industries.', 8, 1),
('ambikapur', 'Ambikapur', 'Surguja', '5.5 kWh/m²/day', '295 days/year', '160+ Projects', '12+ MW Installed', 'CSPDCL Ambikapur Division, School Road', 'CREDA Surguja Division, Collectorate Campus', '["Ring Road","Manendragarh Road","Kedarpur","Namnakala","Sainik School Road"]', 'Gateway to North Chhattisgarh and Surguja region. Rejoy Solar delivers residential rooftop solar and eco-tourism hospitality solar power plants.', 'Full PM Surya Ghar subsidy with expert cold-weather resistant panel framing.', 9, 1),
('dhamtari', 'Dhamtari', 'Dhamtari', '5.7 kWh/m²/day', '305 days/year', '175+ Projects', '14+ MW Installed', 'CSPDCL Dhamtari Division, Civil Lines', 'CREDA Dhamtari Office, Collectorate premises', '["Sihawa Road","Gole Bazar","Rudri","Kurud","Nagri"]', 'Rice bowl and irrigation hub of Central Chhattisgarh. Rejoy Solar supplies rooftop solar for commercial rice mills and residential households.', 'Combined solar water pumping and rooftop solar Net Metering solutions.', 10, 1),
('mahasamund', 'Mahasamund', 'Mahasamund', '5.7 kWh/m²/day', '302 days/year', '150+ Projects', '11+ MW Installed', 'CSPDCL Mahasamund Division, NH-53', 'CREDA Mahasamund Office, District HQ', '["Tumgaon Road","Pithora","Saraipali","Bagbahara","Basna"]', 'Strategic district connecting Chhattisgarh and Odisha. Rapid adoption of PM Surya Ghar rooftop solar systems in urban Mahasamund.', 'Fast-track CSPDCL bi-directional meter installation and bank financing support.', 11, 1),
('janjgir-champa', 'Janjgir & Champa', 'Janjgir-Champa', '5.6 kWh/m²/day', '300 days/year', '210+ Projects', '25+ MW Installed', 'CSPDCL Janjgir Division, Kutchery Chowk', 'CREDA Janjgir Office, Collectorate Campus', '["Champa Industrial Area","Janjgir Town","Akaltara","Nawa Garh","Pamgarh"]', 'Major thermal power & weaving hub in Chhattisgarh. Rejoy Solar installs commercial rooftop solar for spinning mills, schools, and homes.', 'CREDA net metering with 100% direct bank subsidy transfer up to ₹78,000.', 12, 1),
('kawardha', 'Kawardha', 'Kabirdham', '5.6 kWh/m²/day', '300 days/year', '120+ Projects', '9+ MW Installed', 'CSPDCL Kawardha Division, Raipur Road', 'CREDA Kabirdham Office, Collectorate premises', '["Kawardha Town","Pandariya","Bodla","Sahaspur Lohara"]', 'Sugar mill and agricultural zone at the Maikal hills border. Rejoy Solar powers rural sugarcane processing and domestic rooftops.', 'PM Surya Ghar subsidies with CREDA certified solar structure durability.', 13, 1),
('kanker', 'Kanker', 'North Bastar Kanker', '5.8 kWh/m²/day', '310 days/year', '110+ Projects', '8+ MW Installed', 'CSPDCL Kanker Division, NH-30', 'CREDA Kanker Office, District HQ', '["Kanker Town","Charama","Bhanupratappur","Antagarh","Pakhanjur"]', 'Gateway to Bastar with rich sunshine. Rejoy Solar installs hybrid solar systems for government institutions, banks, and homes.', 'Hybrid battery backup solutions with PM Surya Ghar subsidy integration.', 14, 1),
('kondagaon', 'Kondagaon', 'Kondagaon', '5.8 kWh/m²/day', '310 days/year', '95+ Projects', '7+ MW Installed', 'CSPDCL Kondagaon Division, NH-30', 'CREDA Kondagaon Office, Civil Lines', '["Kondagaon Town","Keshkal","Farasgaon","Bade Rajpur","Makarbandha"]', 'Bell metal craft and forest trade center. Clean solar power reduces reliance on diesel generators across Kondagaon.', 'High-yield Mono PERC panels with CREDA net metering support.', 15, 1),
('narayanpur', 'Narayanpur', 'Narayanpur', '5.8 kWh/m²/day', '308 days/year', '45+ Projects', '4+ MW Installed', 'CSPDCL Narayanpur Division', 'CREDA Narayanpur Office, Collectorate Premises', '["Narayanpur Town","Orcha","Garhbengal"]', 'District in Abujhmad hill region. Solar power provides critical off-grid & hybrid energy independence for local communities.', 'Lithium battery energy storage systems (BESS) with long warranty.', 16, 1),
('dantewada', 'Dantewada', 'South Bastar Dantewada', '5.9 kWh/m²/day', '315 days/year', '80+ Projects', '10+ MW Installed', 'CSPDCL Dantewada Division, NMDC Road', 'CREDA Dantewada Office, District Collectorate', '["Dantewada Town","Bacheli","Kirandul","Geedam"]', 'Mining hub home to NMDC operations. High solar yield makes rooftop solar extremely profitable for commercial and domestic users.', 'Heavy duty dust-resistant module frames with CREDA empanelment.', 17, 1),
('sukma', 'Sukma', 'Sukma', '5.9 kWh/m²/day', '315 days/year', '50+ Projects', '5+ MW Installed', 'CSPDCL Sukma Division, NH-30', 'CREDA Sukma Office, District Collectorate', '["Sukma Town","Konta","Chhindgarh"]', 'Southernmost district of Chhattisgarh. Solar power serves as the primary reliable energy solution for medical centers and homes.', 'Full PM Surya Ghar subsidy with guaranteed 25-year panel performance.', 18, 1),
('bijapur', 'Bijapur', 'Bijapur', '5.9 kWh/m²/day', '315 days/year', '40+ Projects', '4+ MW Installed', 'CSPDCL Bijapur Division', 'CREDA Bijapur Office, Collectorate Campus', '["Bijapur Town","Bhopalpatnam","Bairamgarh"]', 'Forest & mineral rich district bordering Telangana. Rejoy Solar provides reliable off-grid and on-grid solar power systems.', 'Off-grid hybrid solar power with lithium storage.', 19, 1),
('baikunthpur', 'Baikunthpur', 'Koriya', '5.5 kWh/m²/day', '295 days/year', '85+ Projects', '6+ MW Installed', 'CSPDCL Baikunthpur Division', 'CREDA Koriya Office, Collectorate Annexe', '["Baikunthpur Town","Sonhat","Charcha Colliery"]', 'Coal mining region in North Chhattisgarh. Transitioning mining townships to rooftop solar power.', 'CSPDCL net metering approval with zero hassle paperwork.', 20, 1),
('manendragarh', 'Manendragarh', 'Manendragarh-Chirmiri-Bharatpur', '5.5 kWh/m²/day', '295 days/year', '90+ Projects', '7+ MW Installed', 'CSPDCL Manendragarh Division', 'CREDA MCB District Office', '["Manendragarh Town","Chirmiri Colliery","Bharatpur","Khadgawan"]', 'Newly created district with coal mining heritage. Rejoy Solar delivers rooftop solar for commercial complexes and residences.', 'PM Surya Ghar ₹78,000 maximum direct bank transfer subsidy.', 21, 1),
('surajpur', 'Surajpur', 'Surajpur', '5.5 kWh/m²/day', '295 days/year', '95+ Projects', '8+ MW Installed', 'CSPDCL Surajpur Division', 'CREDA Surajpur Office, Collectorate Campus', '["Surajpur Town","Bishrampur","Bhaiyathan","Pratappur"]', 'Key agricultural & mining hub in Surguja division. Solar power slashes irrigation and home lighting costs.', 'CREDA certified equipment with 25 years warranty.', 22, 1),
('balrampur', 'Balrampur', 'Balrampur-Ramanujganj', '5.5 kWh/m²/day', '295 days/year', '70+ Projects', '5+ MW Installed', 'CSPDCL Balrampur Division', 'CREDA Balrampur Office, District HQ', '["Balrampur Town","Ramanujganj","Rajpur","Wadrafnagar"]', 'Northern border district near UP and Jharkhand. Rejoy Solar powers border trade centers and residential areas.', 'PM Surya Ghar Muft Bijli Yojana installation support.', 23, 1),
('gariaband', 'Gariaband', 'Gariaband', '5.7 kWh/m²/day', '305 days/year', '80+ Projects', '6+ MW Installed', 'CSPDCL Gariaband Division', 'CREDA Gariaband Office, Collectorate Premises', '["Gariaband Town","Rajim","Chhura","Fingeshwar","Mainpur"]', 'Temple town of Rajim and diamond zone of Gariaband. Rooftop solar helps commercial businesses cut power bills by 90%.', 'Quick net meter connection with CSPDCL.', 24, 1),
('balod', 'Balod', 'Balod', '5.6 kWh/m²/day', '300 days/year', '130+ Projects', '10+ MW Installed', 'CSPDCL Balod Division, Civil Lines', 'CREDA Balod Office, Collectorate Campus', '["Balod Town","Dalli Rajhara","Gurur","Gunderdehi","Dondekala"]', 'Iron ore mining area near Dalli Rajhara. Solar power adoption is surging in domestic and commercial sectors.', 'CREDA approved contractor with complete warranty backup.', 25, 1),
('bemetara', 'Bemetara', 'Bemetara', '5.6 kWh/m²/day', '300 days/year', '110+ Projects', '9+ MW Installed', 'CSPDCL Bemetara Division', 'CREDA Bemetara Office, District HQ', '["Bemetara Town","Saja","Berla","Nawagarh"]', 'Agricultural heartland between Raipur and Durg. Rejoy Solar provides rooftop and solar pumping systems.', 'PM Surya Ghar ₹78,000 direct bank subsidy.', 26, 1),
('baloda-bazar', 'Baloda Bazar', 'Baloda Bazar-Bhatapara', '5.7 kWh/m²/day', '305 days/year', '190+ Projects', '22+ MW Installed', 'CSPDCL Baloda Bazar Division', 'CREDA Baloda Bazar Office', '["Baloda Bazar Town","Bhatapara","Simga","Kasdol","Palari"]', 'Cement capital of India with giant industrial units. Rejoy Solar engineers commercial and heavy industrial solar plants.', '40% Tax depreciation for cement and ancillary manufacturing units.', 27, 1),
('khairagarh', 'Khairagarh', 'Khairagarh-Chhuikhadan-Gandai', '5.6 kWh/m²/day', '300 days/year', '85+ Projects', '6+ MW Installed', 'CSPDCL Khairagarh Division', 'CREDA KCG District Office', '["Khairagarh Town","Chhuikhadan","Gandai","Salhewara"]', 'Cultural & music university city. Rejoy Solar installs green rooftop solar across academic institutions and homes.', 'PM Surya Ghar subsidy with seamless bank EMI options.', 28, 1),
('sarangarh', 'Sarangarh', 'Sarangarh-Bilaigarh', '5.6 kWh/m²/day', '300 days/year', '95+ Projects', '7+ MW Installed', 'CSPDCL Sarangarh Division', 'CREDA Sarangarh Office', '["Sarangarh Town","Bilaigarh","Baramkela"]', 'Royal town and agro-trade area. High adoption of rooftop solar for residential and commercial establishments.', 'CREDA approved equipment and fast DISCOM net metering.', 29, 1),
('mohla', 'Mohla', 'Mohla-Manpur-Ambagarh Chowki', '5.6 kWh/m²/day', '300 days/year', '60+ Projects', '5+ MW Installed', 'CSPDCL Mohla Division', 'CREDA MMA District Office', '["Mohla Town","Manpur","Ambagarh Chowki"]', 'Border district near Maharashtra. Rejoy Solar equips homes and local businesses with resilient solar energy.', 'Hybrid and on-grid solar options with CREDA support.', 30, 1),
('sakti', 'Sakti', 'Sakti', '5.6 kWh/m²/day', '300 days/year', '100+ Projects', '8+ MW Installed', 'CSPDCL Sakti Division', 'CREDA Sakti District Office', '["Sakti Town","Jaijaipur","Malkharoda","Dabhra"]', 'Historical princely town and commercial center. Rejoy Solar delivers rooftop solar for shops, schools, and homes.', 'Up to ₹78,000 direct central subsidy.', 31, 1),
('mungeli', 'Mungeli', 'Mungeli', '5.6 kWh/m²/day', '300 days/year', '90+ Projects', '7+ MW Installed', 'CSPDCL Mungeli Division', 'CREDA Mungeli Office', '["Mungeli Town","Lormi","Pathariya"]', 'Agricultural hub near Achanakmar biosphere. Solar energy provides clean electricity without grid fluctuations.', 'PM Surya Ghar scheme processing.', 32, 1),
('pendra', 'Pendra', 'Gaurela-Pendra-Marwahi', '5.5 kWh/m²/day', '295 days/year', '75+ Projects', '5+ MW Installed', 'CSPDCL Pendra Division', 'CREDA GPM District Office', '["Gaurela","Pendra Town","Marwahi"]', 'Scenic hill district near Amarkantak. Rejoy Solar supplies residential and resort rooftop solar power plants.', 'High performance mono-facial and bi-facial solar modules.', 33, 1),
('jashpur-nagar', 'Jashpur Nagar', 'Jashpur', '5.5 kWh/m²/day', '295 days/year', '80+ Projects', '6+ MW Installed', 'CSPDCL Jashpur Division', 'CREDA Jashpur Office, Collectorate Campus', '["Jashpur Nagar","Kunkuri","Pathalgaon","Bagicha","Duldua"]', 'Tea garden and tribal heartland of North-East Chhattisgarh. High solar adoption for schools, hospitals, and homes.', 'Full government subsidy support with 25 years performance warranty.', 34, 1);

-- 11. Published Blog Articles + SEO + Relational Tag Join Rows
INSERT IGNORE INTO `blog_articles` (
  `title`, `slug`, `category_id`, `excerpt`, `content_html`, `featured_image`, `gallery_json`,
  `author_name`, `read_time`, `tags_json`, `status`, `is_featured`, `published_at`
)
SELECT
  'The Complete 2026 Guide to Solar Tax Credits, Government Subsidies, and Net Metering',
  '2026-guide-solar-subsidies-tax-credits',
  c.id,
  'Learn how to claim up to ₹78,000 PM Surya Ghar subsidy, CREDA approvals, and CSPDCL net metering for your residential or commercial solar installation.',
  '<p>Solar energy adoption across Chhattisgarh has accelerated rapidly thanks to the <strong>PM Surya Ghar: Muft Bijli Yojana</strong> and streamlined CSPDCL bi-directional net metering.</p><h3>Direct Bank Subsidy Tiers</h3><ul><li><strong>1 kW System:</strong> ₹30,000 direct subsidy</li><li><strong>2 kW System:</strong> ₹60,000 direct subsidy</li><li><strong>3 kW to 10 kW System:</strong> ₹78,000 maximum subsidy</li></ul><p>For commercial and industrial consumers, businesses can also claim <strong>40% Accelerated Depreciation</strong> under Section 32 of the Income Tax Act, accelerating capital payback to under 3 years.</p>',
  '',
  '[]',
  'Abhijeet Roy, Clean Energy Consultant',
  '6 min read',
  '["Solar Subsidy","Net Metering","PM Surya Ghar","Chhattisgarh"]',
  'published',
  1,
  NOW()
FROM `blog_categories` c
WHERE c.slug = 'government-policies';

INSERT IGNORE INTO `blog_articles` (
  `title`, `slug`, `category_id`, `excerpt`, `content_html`, `featured_image`, `gallery_json`,
  `author_name`, `read_time`, `tags_json`, `status`, `is_featured`, `published_at`
)
SELECT
  'Bifacial Solar Panels vs Monofacial Panels: Which Yields Higher ROI for Commercial Rooftops?',
  'bifacial-vs-monofacial-solar-panels-roi',
  c.id,
  'Bifacial solar technology absorbs light from both front and rear surfaces, boosting energy generation by up to 28% on reflective roof surfaces.',
  '<p>When planning a commercial or industrial rooftop solar power plant in Raipur, Bhilai, or Korba, selecting module architecture directly impacts your 25-year levelized cost of energy (LCOE).</p><h3>Why N-Type TopCon Bifacial Modules Win</h3><p>By capturing reflected albedo sunlight off cool white roof coatings or galvanized sheds, bifacial arrays generate 10% to 25% more kWh per square meter compared to traditional monofacial modules.</p>',
  '',
  '[]',
  'Deepanshu Chandrawanshi, Technical Director',
  '8 min read',
  '["Bifacial Solar","Commercial ROI","Chhattisgarh"]',
  'published',
  0,
  NOW()
FROM `blog_categories` c
WHERE c.slug = 'technology-innovation';

INSERT IGNORE INTO `blog_articles` (
  `title`, `slug`, `category_id`, `excerpt`, `content_html`, `featured_image`, `gallery_json`,
  `author_name`, `read_time`, `tags_json`, `status`, `is_featured`, `published_at`
)
SELECT
  'How Lithium LFP Smart Battery Storage Enables 24/7 Off-Grid Power & Peak Tariff Shaving',
  'lithium-lfp-battery-storage-guide',
  c.id,
  'Explore how modern high-voltage LFP batteries integrate with hybrid inverters to protect your property against outages and eliminate peak grid pricing.',
  '<p>Energy storage is no longer just a backup luxury—it is a core pillar of modern smart energy management for homes, clinics, and agricultural estates.</p><h3>Key Advantages of LiFePO4 Chemistry</h3><ul><li>6,000+ deep charge/discharge cycles (10+ years lifespan)</li><li>Zero acid fumes or distilled water maintenance</li><li>Rapid 20ms UPS-grade switchover during grid outages</li></ul>',
  '',
  '[]',
  'Rejoy Engineering Team',
  '5 min read',
  '["LFP Battery","Energy Storage","Off-Grid Solar"]',
  'published',
  0,
  NOW()
FROM `blog_categories` c
WHERE c.slug = 'energy-storage';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'blog', b.id, '/blog/2026-guide-solar-subsidies-tax-credits',
  'The Complete 2026 Guide to Solar Subsidies & Net Metering | Rejoy Solar Power',
  'Learn how to claim ₹78,000 PM Surya Ghar subsidy and CSPDCL net metering in Chhattisgarh.',
  'PM Surya Ghar subsidy, CSPDCL net metering, Chhattisgarh solar guide',
  'https://rejoysolarpower.in/blog/2026-guide-solar-subsidies-tax-credits',
  'The Complete 2026 Guide to Solar Subsidies & Net Metering',
  'Claim up to ₹78,000 PM Surya Ghar subsidy in Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Article', '{}'
FROM `blog_articles` b WHERE b.slug = '2026-guide-solar-subsidies-tax-credits';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'blog', b.id, '/blog/bifacial-vs-monofacial-solar-panels-roi',
  'Bifacial vs Monofacial Solar Panels ROI | Rejoy Solar Power',
  'Compare bifacial vs monofacial solar panels for commercial rooftops in Chhattisgarh.',
  'bifacial solar panels, commercial rooftop ROI',
  'https://rejoysolarpower.in/blog/bifacial-vs-monofacial-solar-panels-roi',
  'Bifacial Solar Panels vs Monofacial Panels ROI',
  'Maximize commercial rooftop yield with N-Type TopCon bifacial solar panels.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Article', '{}'
FROM `blog_articles` b WHERE b.slug = 'bifacial-vs-monofacial-solar-panels-roi';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'blog', b.id, '/blog/lithium-lfp-battery-storage-guide',
  'Lithium LFP Smart Battery Storage Guide | Rejoy Solar Power',
  'Discover how Lithium LFP batteries power 24/7 off-grid and hybrid solar systems.',
  'LFP battery storage, hybrid solar inverter Chhattisgarh',
  'https://rejoysolarpower.in/blog/lithium-lfp-battery-storage-guide',
  'Lithium LFP Smart Battery Storage Guide',
  '24/7 off-grid and hybrid solar storage solutions.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'Article', '{}'
FROM `blog_articles` b WHERE b.slug = 'lithium-lfp-battery-storage-guide';

INSERT IGNORE INTO `blog_post_tags` (`article_id`, `tag_id`)
SELECT b.id, t.id
FROM `blog_articles` b
JOIN `blog_tags` t ON t.slug IN ('solar-subsidy','net-metering','pm-surya-ghar','chhattisgarh')
WHERE b.slug = '2026-guide-solar-subsidies-tax-credits';

INSERT IGNORE INTO `blog_post_tags` (`article_id`, `tag_id`)
SELECT b.id, t.id
FROM `blog_articles` b
JOIN `blog_tags` t ON t.slug IN ('bifacial-solar','commercial-roi','chhattisgarh')
WHERE b.slug = 'bifacial-vs-monofacial-solar-panels-roi';

INSERT IGNORE INTO `blog_post_tags` (`article_id`, `tag_id`)
SELECT b.id, t.id
FROM `blog_articles` b
JOIN `blog_tags` t ON t.slug IN ('lfp-battery','energy-storage','off-grid-solar')
WHERE b.slug = 'lithium-lfp-battery-storage-guide';

-- 12. Published News Articles + SEO Metadata
INSERT IGNORE INTO `news_articles` (
  `title`, `slug`, `category`, `short_description`, `content_html`, `featured_image`,
  `author_name`, `status`, `published_at`
) VALUES
(
  'Rejoy Solar Power Crosses 5,000+ Rooftop Solar Installations Across Chhattisgarh',
  'rejoy-solar-crosses-5000-installations-chhattisgarh',
  'Company Milestone',
  'Rejoy Solar Power Pvt. Ltd. celebrates 5,000+ commissioned residential, commercial, and industrial solar plants across Bhilai, Durg, Raipur, and Bilaspur.',
  '<p>Rejoy Solar Power Private Limited has officially surpassed <strong>5,000+ solar installations</strong> and <strong>100+ MW</strong> of clean energy deployed across Chhattisgarh.</p><p>Our Bhilai and Raipur engineering teams continue to lead CREDA and PM Surya Ghar Yojana executions with rapid 5-to-7 day residential commissioning and end-to-end CSPDCL net-metering support.</p>',
  '',
  'Rejoy Solar Press Desk',
  'published',
  NOW()
),
(
  'Special PM Surya Ghar ₹78,000 Subsidy Awareness Camps in Bhilai, Durg & Raipur',
  'pm-surya-ghar-subsidy-camps-bhilai-durg-raipur',
  'Subsidy Update',
  'Homeowners can get instant portal registration, CSPDCL bill assessment, and SBI Surya Ghar loan pre-approval at our Risali Bhilai office.',
  '<p>To help families across Durg, Bhilai, and Raipur claim the full <strong>₹78,000 PM Surya Ghar subsidy</strong>, Rejoy Solar Power is hosting weekly technical consultation drives at our Risali headquarters.</p><p>Bring your latest CSPDCL electricity bill for a complimentary 3D shadow audit and subsidy filing.</p>',
  '',
  'CREDA Liaison Team',
  'published',
  NOW()
);

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'news', n.id, '/news/rejoy-solar-crosses-5000-installations-chhattisgarh',
  'Rejoy Solar Crosses 5,000+ Installations in Chhattisgarh | News',
  'Rejoy Solar Power celebrates 5,000+ rooftop solar installations across Chhattisgarh.',
  'Rejoy Solar Power milestone, 5000 installations Chhattisgarh',
  'https://rejoysolarpower.in/news/rejoy-solar-crosses-5000-installations-chhattisgarh',
  'Rejoy Solar Crosses 5,000+ Rooftop Installations',
  'Over 100+ MW deployed across Chhattisgarh.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'NewsArticle', '{}'
FROM `news_articles` n WHERE n.slug = 'rejoy-solar-crosses-5000-installations-chhattisgarh';

INSERT IGNORE INTO `seo_metadata` (`entity_type`, `entity_id`, `slug`, `seo_title`, `meta_description`, `focus_keywords`, `canonical_url`, `og_title`, `og_description`, `og_image`, `robots`, `schema_type`, `schema_json`)
SELECT 'news', n.id, '/news/pm-surya-ghar-subsidy-camps-bhilai-durg-raipur',
  'PM Surya Ghar ₹78,000 Subsidy Camps in Bhilai, Durg & Raipur | Rejoy Solar',
  'Claim ₹78,000 PM Surya Ghar subsidy with free CSPDCL assessment in Bhilai & Raipur.',
  'PM Surya Ghar camp Bhilai, Durg solar subsidy',
  'https://rejoysolarpower.in/news/pm-surya-ghar-subsidy-camps-bhilai-durg-raipur',
  'PM Surya Ghar ₹78,000 Subsidy Camps',
  'Instant registration & CSPDCL bill assessment.',
  'https://erp.rejoysolarpower.com/logo-dark.png', 'index, follow', 'NewsArticle', '{}'
FROM `news_articles` n WHERE n.slug = 'pm-surya-ghar-subsidy-camps-bhilai-durg-raipur';

INSERT IGNORE INTO `schema_migrations` (`id`, `notes`)
VALUES ('004_frontend_content_migration.sql', 'Migrated company details, stats, hero slides, 8 services, 3 directors, milestones, projects, FAQs, subsidies, 34 CG locations, blogs & news');
