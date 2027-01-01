import type { ReactNode, SVGProps } from 'react'

/** The four places you can be, drawn solid to sit beside the faces. Everything else is Lucide. */
const Solid = ({ children, ...rest }: SVGProps<SVGSVGElement> & { children: ReactNode }) => (
  <svg viewBox="0 0 28 28" width={28} height={28} fill="currentColor" aria-hidden {...rest}>{children}</svg>
)
export const DayIcon = ({ number }: { number: string }) => (
  <Solid>
    <path fillRule="evenodd" d="M8.5 3h11A5.5 5.5 0 0 1 25 8.500v11a5.5 5.5 0 0 1-5.5 5.500h-11A5.5 5.5 0 0 1 3 19.500v-11A5.5 5.5 0 0 1 8.5 3Z" opacity={0.18} />
    <rect x={4.2} y={4.2} width={19.6} height={19.6} rx={5.6} fill="none" stroke="currentColor" strokeWidth={2.4} />
    <text x={14} y={18.4} textAnchor="middle" fontSize={12} style={{ fontFamily: 'Twenty, system-ui', fontWeight: 1000, letterSpacing: '-0.04em' }}>{number}</text>
  </Solid>
)
export const MapIcon = () => (
  <Solid>
    <path fillRule="evenodd" d="M14 2.500c5.4 0 9.5 4 9.5 9.300c0 5.9-4.7 10.3-7.7 13a2.7 2.7 0 0 1-3.6 0c-3-2.7-7.7-7.1-7.7-13c0-5.3 4.1-9.3 9.5-9.300Zm0 5.400a3.9 3.9 0 1 0 0 7.800a3.9 3.9 0 0 0 0-7.800Z" />
  </Solid>
)
export const ChatIcon = () => (
  <Solid>
    <path fillRule="evenodd" d="M14 3c6.6 0 11.5 4.4 11.5 10.200S20.6 23.4 14 23.400c-1.3 0-2.5-.2-3.6-.5c-1.3.9-3.2 1.9-5.2 1.900c-.8 0-1.2-.9-.7-1.500c.7-.9 1.2-2 1.3-3.200c-2.1-1.8-3.3-4.2-3.3-6.900C2.5 7.4 7.4 3 14 3ZM9.9 11.200a1.9 1.9 0 1 0 0 3.800a1.9 1.9 0 0 0 0-3.800Zm8.2 0a1.9 1.9 0 1 0 0 3.800a1.9 1.9 0 0 0 0-3.800Z" />
  </Solid>
)
