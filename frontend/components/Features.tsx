import React from 'react';
import { Code2, Lock, LayoutDashboard, BarChart3, ChevronRight, Zap, Shield, Cpu, Terminal } from 'lucide-react';
import { motion } from 'framer-motion';

const Features: React.FC = () => {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants: any = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: "easeOut",
      },
    },
  };

  return (
    <section id="features" className="py-32 bg-background relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="mb-20">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3, margin: "-100px" }}
            className="flex items-center gap-2 mb-4"
          >
            <div className="h-px w-8 bg-primary" />
            <span className="text-primary font-black uppercase tracking-[0.3em] text-[10px]">Capabilities</span>
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3, margin: "-100px" }}
            className="text-4xl md:text-6xl font-black text-foreground tracking-tighter mb-6"
          >
            Built for the <br />
            <span
              className="inline-block text-transparent bg-clip-text bg-gradient-to-r from-primary to-violet-500"
            >
              next generation
            </span> of developers.
          </motion.h2>
        </div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2, margin: "-100px" }}
          className="grid grid-cols-1 md:grid-cols-12 gap-6"
        >
          {/* Main Feature - Large */}
          <motion.div
            variants={itemVariants}
            className="md:col-span-8 group relative overflow-hidden bg-card rounded-[2.5rem] border border-border/50 p-10 hover:border-primary/50 transition-colors duration-500"
          >
            <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
            <div className="relative z-10 flex flex-col h-full">
              <div className="bg-primary/10 w-14 h-14 rounded-2xl flex items-center justify-center text-primary mb-8 group-hover:scale-110 transition-transform duration-500">
                <Code2 className="w-7 h-7" />
              </div>
              <h3 className="text-3xl font-black text-foreground mb-4 tracking-tight">Interactive Virtual Labs</h3>
              <p className="text-foreground/50 text-lg leading-relaxed max-w-md mb-8">
                Every student gets a full-featured coding environment in seconds. Powered by isolated containers for maximum performance and security.
              </p>
              <div className="mt-auto flex items-center gap-4">
                <div className="flex -space-x-3">
                  {[1, 2, 3, 4].map(idx => (
                    <div key={idx} className="w-8 h-8 rounded-full border-2 border-card bg-foreground/10 flex items-center justify-center text-[8px] font-black uppercase overflow-hidden">
                      <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${idx + 10}`} alt="User" />
                    </div>
                  ))}
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-foreground/30">Used by 10k+ students daily</span>
              </div>
            </div>

            {/* Visual element */}
            <div className="hidden lg:block absolute bottom-[-50px] right-[-20px] w-1/2 opacity-20 group-hover:opacity-40 transition-opacity rotate-[-5deg] pointer-events-none">
              <div className="bg-[#0d1117] p-6 rounded-3xl border border-white/10 shadow-2xl">
                <div className="space-y-3">
                  <div className="h-2 w-3/4 bg-white/10 rounded-full" />
                  <div className="h-2 w-1/2 bg-white/10 rounded-full" />
                  <div className="h-2 w-2/3 bg-primary/20 rounded-full" />
                </div>
              </div>
            </div>
          </motion.div>

          {/* Feature 2 - Tall/Side */}
          <motion.div
            variants={itemVariants}
            className="md:col-span-4 group relative overflow-hidden bg-foreground text-background rounded-[2.5rem] p-10 hover:shadow-2xl hover:shadow-foreground/20 transition-all duration-500"
          >
            <div className="bg-background/10 w-14 h-14 rounded-2xl flex items-center justify-center text-background mb-8 group-hover:rotate-12 transition-transform duration-500">
              <Shield className="w-7 h-7" />
            </div>
            <h3 className="text-2xl font-black mb-4 tracking-tight">Hardened Security</h3>
            <p className="text-background/50 leading-relaxed mb-10">
              Zero-trust architecture keeps your infrastructure safe. Every sandbox is wiped clean after execution.
            </p>
            <div className="space-y-4">
              {['DDoS Protection', 'Resource Limits', 'Network Isolation'].map(item => (
                <div key={item} className="flex items-center gap-3 bg-background/5 p-3 rounded-2xl border border-background/10">
                  <Zap className="w-4 h-4 text-primary" />
                  <span className="text-[10px] font-black uppercase tracking-widest">{item}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Feature 3 - Small */}
          <motion.div
            variants={itemVariants}
            className="md:col-span-4 group bg-card rounded-[2.5rem] border border-border/50 p-8 hover:border-primary/50 transition-colors duration-500"
          >
            <div className="bg-primary/10 w-12 h-12 rounded-xl flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
              <LayoutDashboard className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-foreground mb-3">Teacher Control</h3>
            <p className="text-foreground/50 text-sm leading-relaxed">
              Monitor student progress in real-time. Manage entire classrooms from a single unified telemetry board.
            </p>
          </motion.div>

          {/* Feature 4 - Medium */}
          <motion.div
            variants={itemVariants}
            className="md:col-span-4 group bg-card rounded-[2.5rem] border border-border/50 p-8 hover:border-primary/50 transition-colors duration-500"
          >
            <div className="bg-primary/10 w-12 h-12 rounded-xl flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-foreground mb-3">Automated Grading</h3>
            <p className="text-foreground/50 text-sm leading-relaxed">
              Instant feedback for every submission. Our engine tests code against edge cases automatically.
            </p>
          </motion.div>

          {/* Feature 5 - Small Icon Grid */}
          <motion.div
            variants={itemVariants}
            className="md:col-span-4 group bg-card rounded-[2.5rem] border border-border/50 p-8 hover:border-primary/50 transition-colors duration-500 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-primary/[0.02] opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10 flex flex-col h-full items-center justify-center text-center">
              <div className="flex gap-4 mb-6">
                <div className="w-10 h-10 rounded-full bg-foreground/5 flex items-center justify-center border border-border"><Cpu className="w-5 h-5 text-foreground/40" /></div>
                <div className="w-10 h-10 rounded-full bg-foreground/5 flex items-center justify-center border border-border shadow-inner"><Terminal className="w-5 h-5 text-primary" /></div>
                <div className="w-10 h-10 rounded-full bg-foreground/5 flex items-center justify-center border border-border"><Zap className="w-5 h-5 text-foreground/40" /></div>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">And much more.</h3>
              <p className="text-foreground/40 text-xs font-black uppercase tracking-[0.2em] mb-4">View our API docs</p>
              <ChevronRight className="w-6 h-6 text-primary group-hover:translate-x-2 transition-transform" />
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};

export default Features;