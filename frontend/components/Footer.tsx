import React from 'react';
import { Terminal, Github, Twitter, Linkedin, Zap } from 'lucide-react';

const Footer: React.FC = () => {
  return (
    <footer className="bg-background border-t border-border pt-32 pb-20">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-16 mb-24">
          <div className="md:col-span-4">
            <div className="flex items-center gap-2 mb-8">
              <div className="bg-primary p-2 rounded-lg">
                <Terminal className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-black tracking-tighter text-foreground uppercase">
                learn<span className="text-primary">iQ</span>
              </span>
            </div>
            <p className="text-foreground/40 text-sm leading-relaxed max-w-xs mb-8">
              The advanced platform for modern coding education. Built for scale, security, and developer experience.
            </p>
            <div className="flex gap-4">
              <a href="#" className="w-10 h-10 rounded-full border border-border flex items-center justify-center text-foreground/40 hover:text-foreground hover:border-foreground transition-all">
                <Github className="w-4 h-4" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full border border-border flex items-center justify-center text-foreground/40 hover:text-foreground hover:border-foreground transition-all">
                <Twitter className="w-4 h-4" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full border border-border flex items-center justify-center text-foreground/40 hover:text-foreground hover:border-foreground transition-all">
                <Linkedin className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground mb-8">Platform</h4>
            <ul className="space-y-4">
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Features</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Security</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Infrastructure</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Pricing</a></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground mb-8">Resources</h4>
            <ul className="space-y-4">
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Docs</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">API Reference</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Changelog</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Status</a></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground mb-8">Company</h4>
            <ul className="space-y-4">
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">About</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Blog</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Careers</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Contact</a></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground mb-8">Legal</h4>
            <ul className="space-y-4">
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Privacy</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Terms</a></li>
              <li><a href="#" className="text-sm text-foreground/40 hover:text-foreground transition-colors">Settings</a></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-center gap-8 pt-12 border-t border-border/50">
          <div className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/30">
            © 2026 Learn IQ Technologies Inc.
          </div>
          <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.2em] text-foreground/30">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              All systems operational
            </div>
            <div className="w-1 h-1 rounded-full bg-border" />
            Designed in SF
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
