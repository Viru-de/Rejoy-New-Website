import React, { useEffect, useState } from 'react';
import { useCMS } from '../context/CMSContext';

export const REJOY_LOGO_URL = 'https://erp.rejoysolarpower.com/logo-dark.png';
const LOCAL_FALLBACK_URL = '/logo-dark.png';

interface RejoyLogoProps {
  /**
   * 'dark': Logo for light backgrounds (default)
   * 'light': Inverted/white logo for dark backgrounds
   * 'auto': Default behavior
   */
  variant?: 'dark' | 'light' | 'auto';
  className?: string;
  alt?: string;
  srcOverride?: string;
}

export const RejoyLogo: React.FC<RejoyLogoProps> = ({
  variant = 'auto',
  className = 'h-10 sm:h-12 w-auto',
  alt = 'Rejoy Solar Power',
  srcOverride,
}) => {
  const { cms } = useCMS();
  const preferredUrl = srcOverride || cms?.settings?.logoUrl || REJOY_LOGO_URL;
  const [imgSrc, setImgSrc] = useState(preferredUrl);

  useEffect(() => {
    setImgSrc(preferredUrl);
  }, [preferredUrl]);

  const filterStyle: React.CSSProperties | undefined =
    variant === 'light'
      ? { filter: 'brightness(0) invert(1)' }
      : undefined;

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading="eager"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (imgSrc !== LOCAL_FALLBACK_URL) {
          setImgSrc(LOCAL_FALLBACK_URL);
        }
      }}
      className={`${className} object-contain shrink-0 transition-opacity duration-200`}
      style={filterStyle}
    />
  );
};
