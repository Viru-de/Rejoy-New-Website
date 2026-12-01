import imgResidential from '../assets/images/solar_hero_residential_1785068404255.jpg';
import imgCommercial from '../assets/images/solar_hero_commercial_1785068417548.jpg';
import imgIndustrial from '../assets/images/solar_hero_industrial_1785068433130.jpg';
import imgTechBattery from '../assets/images/solar_tech_battery_1785068449830.jpg';
import imgRooftopInstall from '../assets/images/rooftop_solar_install_1785072837136.jpg';
import imgCommercialPlant from '../assets/images/commercial_solar_plant_1785072851606.jpg';
import imgSolarPump from '../assets/images/solar_water_pump_1785072865941.jpg';
import imgSolarEngineers from '../assets/images/solar_engineers_work_1785072886854.jpg';
import imgResidentialPanels from '../assets/images/residential_solar_panel_1785072904221.jpg';
import imgSolarWaterHeater from '../assets/images/solar_water_heater_1785074230018.jpg';
import imgOnGridSolar from '../assets/images/ongrid_solar_system_1785074246272.jpg';
import imgOffGridSolar from '../assets/images/offgrid_solar_system_1785074260525.jpg';
import imgDirectorAbhijeet from '../assets/images/director_abhijeet_roy_1785154351100.jpg';
import imgDirectorJyoti from '../assets/images/director_jyoti_roy_1785154370090.jpg';
import imgDirectorDeepanshu from '../assets/images/director_deepanshu_c_1785154384339.jpg';

export const SOLAR_ASSET_MAP: Record<string, string> = {
  hero_residential: imgResidential,
  hero_commercial: imgCommercial,
  hero_industrial: imgIndustrial,
  tech_battery: imgTechBattery,
  rooftop_install: imgRooftopInstall,
  commercial_plant: imgCommercialPlant,
  solar_water_pump: imgSolarPump,
  solar_engineers: imgSolarEngineers,
  residential_panels: imgResidentialPanels,
  solar_water_heater: imgSolarWaterHeater,
  ongrid_solar: imgOnGridSolar,
  offgrid_solar: imgOffGridSolar,
  director_abhijeet: imgDirectorAbhijeet,
  director_jyoti: imgDirectorJyoti,
  director_deepanshu: imgDirectorDeepanshu,
};

export function resolveSolarAsset(
  url?: string | null,
  assetKey?: string | null,
  fallback = ''
): string {
  const trimmedUrl = typeof url === 'string' ? url.trim() : '';
  if (trimmedUrl) {
    return trimmedUrl;
  }
  const key = typeof assetKey === 'string' ? assetKey.trim() : '';
  if (key && SOLAR_ASSET_MAP[key]) {
    return SOLAR_ASSET_MAP[key];
  }
  return fallback;
}
