import React from 'react';
import { ShieldCheck, Globe, Cpu, Lock, Terminal, Zap, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';

const TechnicalTrust: React.FC = () => {
  return (
    <section id="trust" className="py-32 bg-background relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-[radial-gradient(circle_at_center,rgba(var(--primary),0.03)_0%,transparent_70%)] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="relative bg-[#0d1117] rounded-[3rem] border border-white/10 overflow-hidden shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)]">
          {/* Top Beam */}
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

          <div className="flex flex-col lg:flex-row">
            {/* Content Side */}
            <div className="flex-1 p-12 lg:p-20">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="flex items-center gap-2 mb-8"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <span className="text-primary font-black uppercase tracking-[0.3em] text-[10px]">Infrastructure</span>
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-4xl lg:text-5xl font-black text-white mb-8 tracking-tighter leading-[0.9]"
              >
                Enterprise security <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-600">built into every lab.</span>
              </motion.h2>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-white/50 text-lg leading-relaxed mb-12 max-w-md"
              >
                Our proprietary Code Execution Engine ensures that student sandboxes are isolated, monitored, and ephemeral.
              </motion.p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                {[
                  { icon: Lock, title: "Zero Trust", desc: "No egress allowed by default." },
                  { icon: Cpu, title: "Hard Limits", desc: "CPU and RAM quotas enforced." },
                  { icon: Globe, title: "Isolated", desc: "VLAN level network separation." },
                  { icon: Zap, title: "Rapid", desc: "Provisioned in under 100ms." }
                ].map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="flex items-start gap-4"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/40">
                      <item.icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-black text-white text-xs uppercase tracking-widest mb-1">{item.title}</h4>
                      <p className="text-[10px] text-white/30 leading-relaxed uppercase font-black">{item.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Terminal Side */}
            <div className="flex-1 bg-black/40 border-l border-white/5 p-12 lg:p-20 font-mono text-xs relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8">
                <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-4 py-1.5 rounded-full">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-emerald-500 font-black uppercase tracking-widest text-[9px]">Engine Status: Active</span>
                </div>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="text-white/20 italic"># GET /v1/health/system</div>
                  <div className="flex gap-4">
                    <span className="text-primary font-black uppercase tracking-widest">System</span>
                    <span className="text-white/60">Checking core modules...</span>
                  </div>
                </div>

                <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-6 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-white/40 uppercase font-black tracking-widest text-[9px]">Sandbox Isolation</span>
                    <span className="text-emerald-500 font-bold">STABLE</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-white/40 uppercase font-black tracking-widest text-[9px]">Resource Quotas</span>
                    <span className="text-emerald-500 font-bold">ENFORCED</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-white/40 uppercase font-black tracking-widest text-[9px]">Syscall Filter</span>
                    <span className="text-emerald-500 font-bold">SECCOMP ON</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-white/20 italic"># systemctl status learniq-executor</div>
                  <div className="text-white/60 leading-relaxed">
                    Active: <span className="text-emerald-500">active (running)</span> since Thu 2026-03-05<br />
                    Main PID: 2831 (gunicorn)<br />
                    Tasks: 142 (limit: 4915)<br />
                    Memory: 1.2G<br />
                    CPU: 4.2%
                  </div>
                </div>

                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: "100%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 2, ease: "easeInOut" }}
                  className="h-1 bg-gradient-to-r from-primary/50 to-transparent rounded-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Call to Action Section */}
        <div className="mt-40 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="inline-block p-1 rounded-full bg-gradient-to-r from-primary to-indigo-600 mb-10"
          >
            <div className="bg-background px-6 py-2 rounded-full">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground/50">Modernize your curriculum today</span>
            </div>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-5xl md:text-7xl font-black text-foreground tracking-tighter mb-12"
          >
            Ready to teach at scale?
          </motion.h2>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-col sm:flex-row justify-center gap-6"
          >
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => window.location.href = '/signup'}
              className="px-12 py-6 bg-foreground text-background rounded-full font-black uppercase tracking-widest text-sm shadow-2xl shadow-foreground/20 transition-all flex items-center justify-center gap-3 group"
            >
              Get Started for Free <Zap className="w-5 h-5 fill-current" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-12 py-6 bg-transparent text-foreground border border-border rounded-full font-black uppercase tracking-widest text-sm transition-all hover:bg-foreground/5"
            >
              Contact Sales
            </motion.button>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default TechnicalTrust;