import React from 'react';
import { Database, Box, Cpu, Wind, ShieldCheck, Terminal } from 'lucide-react';
import { motion } from 'framer-motion';

const TechStack: React.FC = () => {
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
    <section id="tech" className="py-32 bg-background relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <div className="flex flex-col lg:flex-row gap-20 items-start">
          <div className="lg:w-1/2">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="flex items-center gap-2 mb-6"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
                <Cpu className="w-6 h-6" />
              </div>
              <span className="text-primary font-black uppercase tracking-[0.3em] text-[10px]">Architecture</span>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-4xl lg:text-5xl font-black text-foreground mb-8 tracking-tighter leading-tight"
            >
              Built for <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-500 to-sky-500">uncompromising</span> performance.
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-foreground/50 text-lg leading-relaxed mb-12 max-w-md"
            >
              Learn IQ leverages a modern, distributed stack to provide sub-second code execution and seamless real-time collaboration.
            </motion.p>

            <div className="flex flex-wrap gap-4">
              {['OpenAPI v3', 'ISO 27001', 'SOC 2 Ready'].map(badge => (
                <div key={badge} className="px-4 py-2 bg-foreground/[0.03] border border-border rounded-full">
                  <span className="text-[10px] font-black uppercase tracking-widest text-foreground/30">{badge}</span>
                </div>
              ))}
            </div>
          </div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="lg:w-1/2 grid grid-cols-1 sm:grid-cols-2 gap-4 w-full"
          >
            {[
              { icon: Terminal, title: "Next.js 15", desc: "React Framework", color: "text-primary" },
              { icon: Cpu, title: "Flask Edge", desc: "Native API Layer", color: "text-indigo-500" },
              { icon: Database, title: "PostgreSQL", desc: "Vector Optimized", color: "text-blue-500" },
              { icon: Box, title: "Docker Swarm", desc: "Isolation Layer", color: "text-purple-500" },
              { icon: Wind, title: "Tailwind UI", desc: "Design System", color: "text-sky-500" },
              { icon: ShieldCheck, title: "Auth.js", desc: "Security Protocol", color: "text-emerald-500" },
            ].map((tech, i) => (
              <motion.div
                key={i}
                variants={itemVariants}
                className="bg-card p-6 rounded-3xl border border-border/50 hover:border-primary/50 transition-all group relative overflow-hidden"
              >
                <div className="relative z-10 flex items-center gap-4">
                  <div className={`${tech.color} bg-current/5 p-3 rounded-xl transform group-hover:scale-110 transition-transform duration-500`}>
                    <tech.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-foreground text-sm uppercase tracking-tight">{tech.title}</h4>
                    <p className="text-[10px] text-foreground/30 uppercase font-black tracking-widest">{tech.desc}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default TechStack;
