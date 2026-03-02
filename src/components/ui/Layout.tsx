import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Video, Menu, HelpCircle, Globe } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';

const Layout: React.FC = () => {
  const { t, language, setLanguage } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-[#1F2937] border-b border-[#374151] z-50 flex items-center px-4">
        <div className="w-full flex justify-between items-center">
          {/* Left: Logo */}
          <div className="flex items-center space-x-3">
            <div className="h-[54px] relative flex items-center justify-center overflow-visible">
               <img
                 src="/src/assets/logo-new.png"
                 alt="Lumina Vids Logo"
                 className="h-full w-auto object-contain drop-shadow-lg scale-[1.12] origin-center"
               />
            </div>
            <div className="leading-none">
              <div className="text-[30px] sm:text-[34px] font-extrabold tracking-[0.18em] uppercase bg-gradient-to-r from-[#FDBA74] via-[#F97316] to-[#EA580C] bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(249,115,22,0.35)] whitespace-nowrap" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
                Lumina Vids
              </div>
              <div className="text-[10px] tracking-[0.28em] text-[#93A4BC] uppercase mt-0.5">Creative Video Studio</div>
            </div>
          </div>
          
          {/* Right: Navigation (Shifted to the right side as requested) */}
          <div className="flex items-center space-x-8 pr-4">
            <nav className="flex space-x-8">
              <NavLink 
                to="/" 
                className={({ isActive }) => 
                  `flex items-center space-x-2 text-sm font-medium transition-all hover:scale-105 text-[#FF8A1F] ${isActive ? 'drop-shadow-sm font-bold' : ''}`
                }
              >
                <Video size={18} className="text-[#FF8A1F]" />
                <span className="text-[#FF8A1F]">{t('nav.generate')}</span>
              </NavLink>
              <NavLink 
                to="/outputs" 
                className={({ isActive }) => 
                  `flex items-center space-x-2 text-sm font-medium transition-all hover:scale-105 text-[#FF8A1F] ${isActive ? 'drop-shadow-sm font-bold' : ''}`
                }
              >
                <Menu size={18} className="text-[#FF8A1F]" />
                <span className="text-[#FF8A1F]">{t('nav.outputs')}</span>
              </NavLink>
              <NavLink 
                to="/help" 
                className={({ isActive }) => 
                  `flex items-center space-x-2 text-sm font-medium transition-all hover:scale-105 text-[#FF8A1F] ${isActive ? 'drop-shadow-sm font-bold' : ''}`
                }
              >
                <HelpCircle size={18} className="text-[#FF8A1F]" />
                <span className="text-[#FF8A1F]">{t('nav.help')}</span>
              </NavLink>
            </nav>

            <div className="h-6 w-px bg-[#243042]" />

            <div className="flex items-center space-x-2 text-[#FF8A1F] transition-colors">
              <Globe size={16} />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'ka' | 'ru')}
                className="bg-[#1F2937] text-sm text-[#FF8A1F] border border-[#374151] rounded px-2 py-1 focus:outline-none focus:border-[#FF8A1F] hover:border-[#FF8A1F]/50 transition-colors cursor-pointer"
              >
                <option value="en">English</option>
                <option value="ka">áƒ¥áƒáƒ áƒ—áƒ£áƒšáƒ˜</option>
                <option value="ru">Ð ÑƒÑÑÐºÐ¸Ð¹</option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mt-16 p-2">
        <div className="w-full">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;

