import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface SchoolLogoProps {
  logoSrc?: string | null;
  schoolName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SchoolLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-xl',
  xl: 'h-16 w-16 rounded-2xl',
};

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  logoSrc,
  schoolName = 'Sekolah',
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoSrc]);

  const showImage = Boolean(logoSrc) && !failed;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ${
        showImage
          ? 'bg-white p-0.5 ring-1 ring-blue-100 shadow-sm'
          : 'bg-gradient-to-br from-[#1D4ED8] to-[#0F2952] text-white shadow-sm'
      } ${SIZE_CLASSES[size]} ${className}`}
    >
      {showImage ? (
        <img
          src={logoSrc!}
          alt={`Logo ${schoolName}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <GraduationCap className="h-1/2 w-1/2" aria-hidden="true" />
      )}
    </div>
  );
};
