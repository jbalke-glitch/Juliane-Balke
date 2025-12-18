
import React from 'react';

interface IconProps extends React.SVGProps<SVGSVGElement> {
  icon: 'microphone' | 'microphone-slash' | 'stop';
}

const icons = {
  microphone: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m12 0v-1.5a6 6 0 00-12 0v1.5m12 0v-1.5a6 6 0 00-12 0v1.5m0-6.32a6.36 6.36 0 011.24-3.557m1.24-3.557A6.36 6.36 0 0112 3c1.667 0 3.218.67 4.364 1.763m-8.728 0A6.36 6.36 0 0112 3c1.667 0 3.218.67 4.364 1.763"
    />
  ),
  'microphone-slash': (
     <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75 6.75 20.25m10.5-10.5a6.36 6.36 0 0 0-1.24-3.557M12 3c1.667 0 3.218.67 4.364 1.763m-8.728 0A6.36 6.36 0 0 1 12 3c-1.667 0-3.218.67-4.364 1.763m0 0A6.36 6.36 0 0 0 6 9.75v1.5m6-1.5v-1.5a6.36 6.36 0 0 0-1.24-3.557m0 0v-1.5a6 6 0 0 0-12 0v1.5m0 0a6 6 0 0 0 6 6m6-6v-1.5a6 6 0 0 0-6-6m0 0v-1.5a6 6 0 0 0-6 6v1.5m6-6H9m6 0h.008v.008H15V9.75" />
  ),
  stop: (
     <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
  ),
};

export const Icon: React.FC<IconProps> = ({ icon, ...props }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      {...props}
    >
      {icons[icon]}
    </svg>
  );
};
