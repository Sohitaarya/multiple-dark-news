import React, { useState, useEffect } from 'react';
import {
  Menu,
  X,
  Sparkles,
  ArrowRight,
  ExternalLink,
  Code2,
  Wrench,
  Shield,
  Layers,
  Film,
  BookOpen
} from 'lucide-react';
import { SOHIT_AARYA_DATA } from '../../data/sohitPortfolioData';

interface PortfolioNavbarProps {
  onNavigateTools: () => void;
  onOpenVideoEditing: () => void;
  onOpenBooksStore?: () => void;
  activeSection: string;
}

export const PortfolioNavbar: React.FC<PortfolioNavbarProps> = ({
  onNavigateTools,
  onOpenVideoEditing,
  onOpenBooksStore,
  activeSection
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { label: '01 About', href: '#about', id: 'about' },
    { label: '02 What I Do', href: '#services', id: 'services' },
    { label: '03 331 Tools', href: '#tools-ecosystem', id: 'tools-ecosystem' },
    { label: '04 Projects', href: '#projects', id: 'projects' },
    { label: '05 Progress', href: '#progress', id: 'progress' },
    { label: '06 Social', href: '#social', id: 'social' },
    { label: '07 Journey', href: '#journey', id: 'journey' },
    { label: '08 Contact', href: '#contact', id: 'contact' }
  ];

  const scrollTo = (href: string) => {
    setIsMobileMenuOpen(false);
    const id = href.replace('#', '');
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-[#080808]/90 backdrop-blur-xl border-b border-[#222222] py-3.5 shadow-2xl shadow-black/80'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Logo / Wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 group cursor-pointer text-left shrink-0 whitespace-nowrap"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF2638] to-[#990011] p-0.5 shadow-lg shadow-[#FF2638]/20 group-hover:shadow-[#FF2638]/40 transition-all shrink-0">
              <div className="w-full h-full bg-[#080808] rounded-[10px] flex items-center justify-center font-black tracking-tighter text-[#FF2638] text-sm group-hover:text-white transition-colors">
                SA
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm xl:text-base font-black tracking-wider text-white uppercase group-hover:text-[#FF2638] transition-colors">
                  SOHIT AARYA
                </span>
                <span className="text-[#FF2638] font-black tracking-tighter text-sm italic">
                  ///
                </span>
              </div>
              <div className="text-[9px] font-mono tracking-widest text-neutral-400 uppercase">
                DEVELOPER • CREATOR • ECOSYSTEM
              </div>
            </div>
          </button>

          {/* Desktop Nav Links */}
          <div className="hidden xl:flex items-center gap-0.5 text-[11px] font-bold uppercase tracking-wide text-neutral-400 whitespace-nowrap">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => scrollTo(link.href)}
                className={`px-2 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeSection === link.id
                    ? 'text-white bg-[#1a1a1a] border border-[#FF2638]/40 shadow-sm shadow-[#FF2638]/20'
                    : 'hover:text-white hover:bg-neutral-900/60'
                }`}
              >
                {link.label}
              </button>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="hidden sm:flex items-center gap-2 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={onOpenVideoEditing}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-neutral-200 hover:text-white bg-[#141414] hover:bg-[#1f1f1f] border border-[#2b2b2b] hover:border-[#FF2638]/50 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5 text-[#FF2638]" />
              <span>Video Editing</span>
            </button>

            {onOpenBooksStore && (
              <button
                type="button"
                onClick={onOpenBooksStore}
                className="hidden 2xl:flex px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-amber-200 hover:text-white bg-[#141414] hover:bg-[#1f1f1f] border border-[#2b2b2b] hover:border-amber-500/50 transition-all items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>PDF Books</span>
              </button>
            )}

            {/* Quick Link to 331 Tools Suite */}
            <button
              type="button"
              onClick={onNavigateTools}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-neutral-300 hover:text-white bg-[#141414] hover:bg-[#1f1f1f] border border-[#2b2b2b] transition-all flex items-center gap-1.5 cursor-pointer shadow-inner whitespace-nowrap shrink-0"
              title="Open Standalone 331 Tools Suite"
            >
              <Wrench className="w-3.5 h-3.5 text-[#FF2638]" />
              <span>331 Tools</span>
            </button>

            {/* Let's Connect CTA */}
            <button
              onClick={() => scrollTo('#contact')}
              className="px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#D91427] hover:from-[#ff3d4e] hover:to-[#eb1c30] shadow-lg shadow-[#FF2638]/30 hover:shadow-[#FF2638]/50 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>LET&apos;S CONNECT</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="xl:hidden p-2 rounded-xl bg-[#141414] border border-[#262626] text-neutral-300 hover:text-white transition-colors"
            aria-label="Toggle Navigation Menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="xl:hidden bg-[#0a0a0a]/95 border-b border-[#222222] backdrop-blur-2xl px-4 py-6 mt-3 space-y-4 shadow-2xl">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => scrollTo(link.href)}
                className={`p-2.5 rounded-xl text-left text-xs font-bold uppercase tracking-wider transition-all ${
                  activeSection === link.id
                    ? 'text-white bg-[#1f1f1f] border border-[#FF2638]/40'
                    : 'text-neutral-400 hover:text-white bg-[#121212]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenVideoEditing();
              }}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-[#181214] border border-[#FF2638]/40 flex items-center justify-center gap-2"
            >
              <Film className="w-4 h-4 text-[#FF2638]" />
              <span>Video Editing Services</span>
            </button>

            {onOpenBooksStore && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenBooksStore();
                }}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-amber-200 bg-[#171510] border border-amber-500/40 flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span>PDF Books Store</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                onNavigateTools();
              }}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-neutral-200 bg-[#141414] border border-[#2b2b2b] flex items-center justify-center gap-2"
            >
              <Wrench className="w-4 h-4 text-[#FF2638]" />
              <span>Explore All 331 Online Tools</span>
            </button>

            <button
              onClick={() => scrollTo('#contact')}
              className="w-full py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#D91427] flex items-center justify-center gap-2 shadow-lg shadow-[#FF2638]/40"
            >
              <span>LET&apos;S CONNECT NOW</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </nav>
  );
};
