const PATHS = {
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM20 20l-4.6-4.6',
  gear: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7',
  down: 'M5 9l7 7 7-7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  data: 'M12 8c4 0 7-1.1 7-2.5S16 3 12 3 5 4.1 5 5.5 8 8 12 8zM5 5.5v13C5 20 8 21 12 21s7-1 7-2.5v-13M5 12c0 1.4 3 2.5 7 2.5s7-1.1 7-2.5',
  route: 'M6 17.5v-7a4 4 0 0 1 4-4h4M18 6.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 19.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  pulse: 'M4 13h3l3-8 4 14 3-6h3',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  people: 'M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3 19c0-3 2.5-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .7 3 2.3 3 4.5',
  chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  close: 'M6 6l12 12M18 6L6 18',
  chat: 'M4 20l1.3-4A8 8 0 1 1 8.5 19z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  warn: 'M12 4L2.8 19.5h18.4zM12 10v4M12 16.8h.01',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5',
  phone: 'M7 3h10v18H7zM11 18h2',
  lock: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  offline: 'M4 4l16 16M2.5 9a15 15 0 0 1 4-2.6M10.5 5.1A15 15 0 0 1 21.5 9M6 12.7a10 10 0 0 1 3-1.8M14.5 11a10 10 0 0 1 3.5 1.7M9.5 16.3a5 5 0 0 1 5 0M12 20h.01',
}
export type IconName = keyof typeof PATHS

export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
