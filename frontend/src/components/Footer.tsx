import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Globe,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  FooterBackgroundGradient,
  TextHoverEffect,
} from '@/components/ui/hover-footer';

interface FooterNavItem {
  label: string;
  to: string;
  pulse?: boolean;
}

export function Footer() {
  const { user, isAuthenticated } = useAuth();
  const canOrganize = user?.role === 'ORGANIZER' || user?.role === 'ADMIN';
  const isScanner = user?.role === 'SCANNER';

  const discoverLinks: FooterNavItem[] = [
    { label: 'Home', to: '/' },
    { label: 'Browse Events', to: '/events', pulse: true },
    ...(isAuthenticated && !isScanner
      ? [
          { label: 'My Ticket Wallet', to: '/my-tickets' },
          { label: 'Order History', to: '/my-account' },
        ]
      : isScanner
        ? [{ label: 'Gate Scanner', to: '/scanner' }]
        : [{ label: 'Member Sign In', to: '/login' }]),
  ];

  const platformLinks: FooterNavItem[] = [
    { label: 'For Business & Events', to: '/organization' },
    ...(canOrganize
      ? [
          { label: 'Organizer Studio', to: '/organizer' },
          { label: 'Create Event', to: '/organizer/events/new' },
        ]
      : [
          { label: 'Host an Event', to: '/register/organization' },
          ...(!isAuthenticated
            ? [{ label: 'Customer Sign Up', to: '/register' }]
            : []),
        ]),
    ...(user?.role === 'ADMIN' ? [{ label: 'Admin Console', to: '/admin' }] : []),
    ...(isAuthenticated ? [{ label: 'Inspect Ticket', to: '/tickets' }] : []),
  ];

  const contactInfo = [
    {
      icon: <Mail size={17} className="text-[#10B981] shrink-0" />,
      text: 'support@eticket.com.kh',
      href: 'mailto:support@eticket.com.kh',
    },
    {
      icon: <Phone size={17} className="text-[#10B981] shrink-0" />,
      text: '+855 23 880 420',
      href: 'tel:+85523880420',
    },
    {
      icon: <MapPin size={17} className="text-[#10B981] shrink-0" />,
      text: 'Diamond Island, Phnom Penh',
    },
  ];

  const quickRouteIcons = [
    { icon: <Ticket size={18} />, label: 'Browse Events', to: '/events' },
    { icon: <CalendarDays size={18} />, label: 'Home Discovery', to: '/' },
    {
      icon: <QrCode size={18} />,
      label: canOrganize ? 'Gate Scanner Studio' : isScanner ? 'Gate Scanner' : 'My Tickets',
      to: canOrganize ? '/organizer/scanner' : isScanner ? '/scanner' : '/my-tickets',
    },
    {
      icon: <ShieldCheck size={18} />,
      label: canOrganize ? 'Organizer Studio' : 'Register Organization',
      to: canOrganize ? '/organizer' : '/register/organization',
    },
    {
      icon: <Globe size={18} />,
      label: isAuthenticated && !isScanner ? 'My Account' : isScanner ? 'Inspect Ticket' : 'Sign In',
      to: isAuthenticated && !isScanner ? '/my-account' : isScanner ? '/tickets' : '/login',
    },
  ];

  return (
    <div className="no-print mx-auto w-full max-w-[1320px] px-[clamp(18px,3vw,40px)] pb-6 pt-4">
      <footer className="bg-[#052E25] border border-[#145C48]/70 relative h-fit rounded-3xl overflow-hidden shadow-2xl text-[#C2D9CF]">
        <div className="max-w-7xl mx-auto p-8 sm:p-12 lg:p-14 z-40 relative">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.9fr_1fr_1.15fr_1fr] gap-10 md:gap-8 lg:gap-10 pb-10">
            {/* Brand section */}
            <div className="flex flex-col space-y-4">
              <div className="flex items-center space-x-2.5">
                <span
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#087F5B] text-white shadow"
                  aria-hidden="true"
                >
                  <Ticket size={18} />
                </span>
                <span className="text-white text-xl font-bold tracking-tight">
                  Universal E-Ticket
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#C2D9CF]">
                Modern ticketing infrastructure for concerts, conferences,
                cultural festivals, and live venues—built for speed, clarity, and
                gate integrity.
              </p>
            </div>

            {/* Discover */}
            <div>
              <h4 className="text-white text-base font-semibold mb-5">
                Discover
              </h4>
              <ul className="space-y-3 text-sm">
                {discoverLinks.map((link) => (
                  <li key={link.to + link.label} className="relative w-fit">
                    <Link
                      to={link.to}
                      className="text-[#C2D9CF] hover:text-[#34D399] transition-colors"
                    >
                      {link.label}
                    </Link>
                    {link.pulse && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 -right-3.5 w-2 h-2 rounded-full bg-[#10B981] animate-pulse"
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Organizers & Platform */}
            <div>
              <h4 className="text-white text-base font-semibold mb-5">
                Organizers &amp; Gate
              </h4>
              <ul className="space-y-3 text-sm">
                {platformLinks.map((link) => (
                  <li key={link.to + link.label}>
                    <Link
                      to={link.to}
                      className="text-[#C2D9CF] hover:text-[#34D399] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact Us */}
            <div>
              <h4 className="text-white text-base font-semibold mb-5">
                Contact Us
              </h4>
              <ul className="space-y-3.5 text-sm">
                {contactInfo.map((item) => (
                  <li key={item.text} className="flex items-center space-x-3">
                    {item.icon}
                    {item.href ? (
                      <a
                        href={item.href}
                        className="text-[#C2D9CF] hover:text-[#34D399] transition-colors"
                      >
                        {item.text}
                      </a>
                    ) : (
                      <span className="text-[#C2D9CF]">{item.text}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Payment Methods (ABA PayWay Guidelines) */}
            <div className="sm:col-span-2 lg:col-span-1">
              <h4 className="text-white text-xs font-bold uppercase tracking-[0.14em] mb-4">
                Payment Methods
              </h4>
              <p className="text-sm text-[#9CB8AE] mb-3">We accept:</p>
              <div
                className="flex items-center gap-2.5 flex-wrap"
                aria-label="Accepted payment methods: ABA Pay and KHQR"
              >
                <span
                  className="inline-flex items-center justify-center rounded-lg ring-1 ring-white/15 shadow-sm overflow-hidden transition-transform hover:-translate-y-0.5"
                  title="ABA PAY"
                >
                  <svg
                    width="62"
                    height="36"
                    viewBox="7 0.5 40 19"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    role="img"
                    aria-label="ABA"
                  >
                    <rect x="7" y="0.5" width="40" height="19" rx="3.2" fill="#055E7C" />
                    <path
                      d="M21.2207 14.469H19.6494L19.1543 12.9954H16.3291L15.8535 14.469H14.2744L16.8662 7.30005H18.5967L21.2207 14.469ZM26.7549 7.30005C28.2635 7.30005 29.0419 7.94705 29.042 9.11255C29.042 9.8294 28.7603 10.3198 28.1719 10.5891C28.932 10.8891 29.2988 11.4465 29.2988 12.2874C29.2988 13.6516 28.3653 14.469 26.6455 14.469H23.3232V7.30005H26.7549ZM37.7256 14.469H36.1553L35.6572 12.9954H32.832L32.3564 14.469H30.7803L33.3682 7.30005H35.0996L37.7256 14.469ZM24.7617 13.1741H26.5322C27.3526 13.174 27.7401 12.901 27.7402 12.2454C27.7402 11.5456 27.3523 11.2952 26.5225 11.2952H24.7617V13.1741ZM16.7236 11.7874H18.749L17.7393 8.7356L16.7236 11.7874ZM33.2256 11.7874H35.251L34.2402 8.7356L33.2256 11.7874ZM24.7617 10.0706H26.4727C27.1895 10.0705 27.5361 9.84142 27.5361 9.29126C27.5361 8.73551 27.183 8.54517 26.4609 8.54517H24.7617V10.0706Z"
                      fill="white"
                    />
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M38.4004 8.72438H39.8065V5.87573H38.4004V8.72438Z"
                      fill="#ED1C24"
                    />
                  </svg>
                </span>

                <span
                  className="inline-flex items-center justify-center rounded-lg ring-1 ring-white/15 shadow-sm overflow-hidden transition-transform hover:-translate-y-0.5"
                  title="KHQR — Scan with any banking app"
                >
                  <svg
                    width="62"
                    height="36"
                    viewBox="7 15.8 37.14 19"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    role="img"
                    aria-label="KHQR"
                  >
                    <rect x="7" y="15.8" width="37.14" height="19" rx="3.2" fill="#E1232E" />
                    <path
                      d="M36.124 27.5403L35.0596 27.55L34.7979 27.3049L34.2168 26.761L33.4141 26.0081H34.4785L36.124 27.5403ZM16.7568 25.0549L18.8955 23.05H19.9414L17.6182 25.2092L20.0479 27.5491H18.9824L16.7568 25.4534V27.5491H15.876V23.05H16.7568V25.0549ZM21.5674 24.928H24.0254V23.05H24.8867V27.5491H24.0254V25.5989H21.5674V27.5491H20.7061V23.05H21.5674V24.928ZM29.8135 23.05C30.22 23.05 30.5488 23.3585 30.5488 23.7395V27.0686L29.7939 26.3606V24.2288C29.7937 23.966 29.5715 23.7571 29.291 23.7571H27.0166C26.7361 23.7571 26.513 23.9659 26.5127 24.2288V26.3606C26.5127 26.6236 26.7359 26.8323 27.0166 26.8323H29.291L30.0459 27.5403H26.4941C26.0877 27.5403 25.758 27.2317 25.7578 26.8508V23.7395C25.7578 23.3585 26.0876 23.05 26.4941 23.05H29.8135ZM33.7334 23.05C35.0497 23.05 36.1143 24.0577 36.1143 25.2913H35.3594C35.3594 24.4477 34.6237 23.7581 33.7236 23.7581C33.0075 23.7582 32.3789 24.1935 32.166 24.8284C32.1176 24.9826 32.0879 25.1371 32.0879 25.2913V27.5403H32.0693C31.6628 27.5403 31.333 27.2318 31.333 26.8508V25.2913H31.3428C31.3428 24.6746 31.6139 24.0847 32.0977 23.6584C32.5428 23.2685 33.1237 23.0501 33.7334 23.05ZM28.7588 24.4739C28.9231 24.465 29.039 24.5741 29.0391 24.719V26.134H27.5293C27.3744 26.134 27.2578 26.0162 27.2578 25.8801V24.7278C27.2581 24.5829 27.3843 24.4739 27.5293 24.4739H28.7588Z"
                      fill="white"
                    />
                  </svg>
                </span>
              </div>
              <p className="text-[11.5px] text-[#7D9B90] mt-2.5">
                Secured by ABA PayWay
              </p>
            </div>
          </div>

          <hr className="border-t border-[#145C48]/70 my-6" />

          {/* Footer bottom */}
          <div className="flex flex-col md:flex-row justify-between items-center text-xs sm:text-sm gap-4">
            <div className="flex items-center space-x-5 text-[#91A198]">
              {quickRouteIcons.map(({ icon, label, to }) => (
                <Link
                  key={label}
                  to={to}
                  aria-label={label}
                  title={label}
                  className="hover:text-[#34D399] transition-colors"
                >
                  {icon}
                </Link>
              ))}
            </div>

            <p className="text-center md:text-right text-[#91A198]">
              &copy; {new Date().getFullYear()} Universal E-Ticketing Platform ·
              Ivory &amp; Emerald System
            </p>
          </div>
        </div>

        {/* Interactive Forest/Emerald Brand Hover Typography */}
        <div className="lg:flex hidden h-[15rem] -mt-10 -mb-12 relative z-20 px-8">
          <TextHoverEffect text="E-TICKET" />
        </div>

        <FooterBackgroundGradient />
      </footer>
    </div>
  );
}

export default Footer;
