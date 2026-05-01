import React, { useRef } from 'react';
import { Zap, ArrowRight, Terminal, Cpu, Globe, CheckCircle2 } from 'lucide-react';
import { motion, useScroll, useTransform, useSpring } from 'framer-motion';

const Hero: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"]
  });

  const y1 = useTransform(scrollYProgress, [0, 1], [0, 250]);
  const opacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [1, 1, 0, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.8], [1, 0.85]);

  const springConfig = { stiffness: 100, damping: 30, restDelta: 0.001 };
  const smoothY = useSpring(y1, springConfig);

  return (
    <section ref={containerRef} className="relative min-h-[110vh] flex flex-col items-center justify-start pt-40 pb-20 overflow-hidden bg-background">
      {/* Premium Background Effects */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* Main Spotlight */}
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-full max-w-[1200px] aspect-square bg-primary/20 rounded-full blur-[160px] opacity-50 animate-pulse" />

        {/* Animated Orbs */}
        <motion.div
          animate={{
            x: [0, 100, 0],
            y: [0, -50, 0],
            opacity: [0.3, 0.5, 0.3]
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-1/4 left-1/4 w-[400px] h-[400px] bg-indigo-500/10 rounded-full blur-[120px]"
        />
        <motion.div
          animate={{
            x: [0, -100, 0],
            y: [0, 50, 0],
            opacity: [0.2, 0.4, 0.2]
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-purple-500/10 rounded-full blur-[120px]"
        />

        {/* Grid Pattern */}
        <div className="absolute inset-0 opacity-[0.2] [mask-image:radial-gradient(ellipse_at_center,black,transparent_80%)] bg-[linear-gradient(to_right,hsl(var(--foreground))_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--foreground))_1px,transparent_1px)] bg-[size:40px_40px]" />

        {/* Subtle Horizontal Lines */}
        <div className="absolute inset-0 bg-[path('M0_0.5H1000')_repeat-y] bg-[length:100%_40px] opacity-[0.05]" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full text-center">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-[0.2em] mb-10 backdrop-blur-md shadow-[0_0_20px_rgba(var(--primary),0.1)]"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
          Scale your classroom with Learn IQ
        </motion.div>

        {/* Hero Headline */}
        <div className="relative mb-12">
          <motion.h1
            initial={{ opacity: 0, filter: 'blur(10px)', y: 20 }}
            animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="text-6xl md:text-8xl lg:text-[10rem] font-black text-foreground tracking-[-0.05em] leading-[0.85] mb-8"
          >
            Teach once.<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-blue-500 to-indigo-600 animate-gradient-x p-2">
              Learn forever.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="text-lg md:text-xl text-foreground/50 max-w-3xl mx-auto leading-relaxed font-medium mb-12 px-4"
          >
            The world's most advanced platform for coding education. Create secure environments, automate grading, and provide real-time feedback in seconds.
          </motion.p>
        </div>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-24"
        >
          <motion.button
            whileHover={{ scale: 1.02, translateY: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.location.href = '/signup'}
            className="w-full sm:w-auto px-10 py-5 bg-foreground text-background rounded-full font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-3 group relative overflow-hidden shadow-2xl shadow-foreground/10"
          >
            <span>Start Building for Free</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02, backgroundColor: "rgba(var(--foreground), 0.05)" }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              const el = document.getElementById('features');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="w-full sm:w-auto px-10 py-5 bg-transparent text-foreground border border-border rounded-full font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-3 backdrop-blur-md"
          >
            Request a Demo <Globe className="w-4 h-4 opacity-50" />
          </motion.button>
        </motion.div>

        {/* Hero Image/Mockup Container */}
        <motion.div
          style={{ y: smoothY, opacity, scale }}
          initial={{ opacity: 0, y: 100 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.2, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-6xl mx-auto group"
        >
          {/* Decorative Glow behind the window */}
          <div className="absolute -inset-4 bg-gradient-to-r from-primary/30 to-purple-500/30 rounded-[2.5rem] blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />

          <div className="relative bg-[#0d1117] rounded-[2.5rem] overflow-hidden border border-white/10 shadow-[0_40px_100px_-20px_rgba(0,0,0,0.5)]">
            {/* Toolbar */}
            <div className="flex items-center justify-between px-8 py-5 bg-white/[0.03] border-b border-white/10">
              <div className="flex gap-2">
                <div className="w-3 h-3 rounded-full bg-[#ff5f56]" />
                <div className="w-3 h-3 rounded-full bg-[#ffbd2e]" />
                <div className="w-3 h-3 rounded-full bg-[#27c93f]" />
              </div>
              <div className="flex items-center gap-4 text-[10px] text-white/30 font-bold uppercase tracking-widest">
                <div className="flex items-center gap-1.5 bg-white/5 px-4 py-1.5 rounded-full border border-white/5">
                  <Terminal className="w-3 h-3" /> main.py
                </div>
                <div className="flex items-center gap-1.5 bg-white/5 px-4 py-1.5 rounded-full border border-white/5 opacity-50">
                  <Cpu className="w-3 h-3" /> debugger
                </div>
              </div>
              <div className="w-12" />
            </div>

            {/* Code Content */}
            <div className="p-10 text-left font-mono text-[14px] leading-[1.6] relative">
              {/* Scanline Effect */}
              <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(to_bottom,transparent_50%,black_50%)] bg-[size:100%_4px]" />

              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">1</span>
                <span><span className="text-[#ff7b72]">class</span> <span className="text-[#d2a8ff]">LearnIQProject</span>:</span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">2</span>
                <span className="pl-6"><span className="text-[#ff7b72]">def</span> <span className="text-[#d2a8ff]">__init__</span>(<span className="text-[#ffa657]">self</span>, name):</span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">3</span>
                <span className="pl-12"><span className="text-[#ffa657]">self</span>.name = name</span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">4</span>
                <span className="pl-12"><span className="text-[#ffa657]">self</span>.status = <span className="text-[#a5d6ff]">"ready"</span></span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">5</span>
                <span></span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">6</span>
                <span className="text-[#8b949e] italic"># Seamlessly deploy to isolated containers</span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">7</span>
                <span><span className="text-[#79c0ff]">lab</span> = LearnIQProject(<span className="text-[#a5d6ff]">"intro-to-python"</span>)</span>
              </div>
              <div className="flex gap-8 group/line">
                <span className="text-white/10 select-none w-4 text-right">8</span>
                <span><span className="text-[#79c0ff]">lab</span>.deploy()</span>
              </div>

              {/* Execution Feedback Overlay */}
              <motion.div
                initial={{ opacity: 0, x: 20, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ delay: 0.8, duration: 0.6, ease: "easeOut" }}
                className="absolute top-1/2 right-12 translate-y-[-50%] p-8 bg-[#161b22]/80 border border-white/10 rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-3xl max-w-xs z-20"
              >
                <div className="flex items-center gap-2 text-[#238636] font-black text-[10px] uppercase tracking-widest mb-4">
                  <div className="w-2 h-2 rounded-full bg-[#238636] animate-pulse" /> Deployment Status
                </div>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-[#238636] mt-0.5" />
                    <div>
                      <div className="text-white font-bold text-xs uppercase tracking-tight">Environment Built</div>
                      <div className="text-white/40 text-[10px] uppercase font-black">Docker Image: python:3.11-alpine</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-[#238636] mt-0.5" />
                    <div>
                      <div className="text-white font-bold text-xs uppercase tracking-tight">Security Passed</div>
                      <div className="text-white/40 text-[10px] uppercase font-black">Sandbox isolation confirmed</div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/5 mt-4">
                    <div className="flex justify-between items-center bg-white/5 py-3 px-4 rounded-xl">
                      <span className="text-[10px] text-white/30 uppercase font-black">Latency</span>
                      <span className="text-xs text-[#238636] font-bold">42ms</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </motion.div>

        {/* Logo Cloud / Trust Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 1 }}
          className="mt-32 pt-20 border-t border-border/50"
        >
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground/30 mb-10">Trusted by modern engineering teams</p>
          <div className="flex flex-wrap justify-center items-center gap-12 md:gap-20 opacity-30 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-700">
            <div className="flex items-center gap-2"><Cpu className="w-6 h-6" /><span className="text-lg font-black tracking-tighter uppercase italic">Micro-Labs</span></div>
            <div className="flex items-center gap-2"><Globe className="w-6 h-6" /><span className="text-lg font-black tracking-tighter uppercase italic">GlobalTech</span></div>
            <div className="flex items-center gap-2"><Zap className="w-6 h-6" /><span className="text-lg font-black tracking-tighter uppercase italic">HyperLoop</span></div>
            <div className="flex items-center gap-2"><Terminal className="w-6 h-6" /><span className="text-lg font-black tracking-tighter uppercase italic">CodeStream</span></div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Hero;