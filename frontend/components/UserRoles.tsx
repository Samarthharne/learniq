import React, { useState } from 'react';
import { GraduationCap, Briefcase, Zap, CheckCircle2, Terminal, Cpu, Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const UserRoles: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'student' | 'educator'>('student');

  const itemVariants: any = {
    hidden: { opacity: 0, x: -20 },
    visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: "easeOut" } }
  };

  return (
    <section id="roles" className="py-32 bg-background relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col items-center text-center mb-24">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-foreground/5 border border-border mb-8"
          >
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/40">Tailored Experiences</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-6xl font-black text-foreground tracking-tighter mb-12"
          >
            One platform.<br />
            <span
              className="inline-block text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 via-primary to-purple-600 animate-gradient-x"
            >
              Infinite possibilities.
            </span>
          </motion.h2>

          <div className="inline-flex bg-foreground/5 p-1 rounded-full border border-border backdrop-blur-md">
            <button
              onClick={() => setActiveTab('student')}
              className={`px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'student' ? 'bg-foreground text-background shadow-lg' : 'text-foreground/40 hover:text-foreground'
                }`}
            >
              For Students
            </button>
            <button
              onClick={() => setActiveTab('educator')}
              className={`px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'educator' ? 'bg-foreground text-background shadow-lg' : 'text-foreground/40 hover:text-foreground'
                }`}
            >
              For Educators
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial="hidden"
              animate="visible"
              exit="hidden"
              variants={itemVariants}
              className="space-y-12"
            >
              <div className="space-y-6">
                <h3 className="text-3xl font-black text-foreground tracking-tight">
                  {activeTab === 'student' ? (
                    <>Master the <span
                      className="inline-block text-primary italic border-b-2 border-primary/20"
                    >craft of code.</span></>
                  ) : (
                    <>Inspire the <span
                      className="inline-block text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-rose-500"
                    >next generation.</span></>
                  )}
                </h3>
                <p className="text-foreground/50 text-lg leading-relaxed max-w-md font-medium">
                  {activeTab === 'student'
                    ? 'Dive into assignments with zero setup. Our virtual labs provide everything you need to build, test, and deploy.'
                    : 'Manage your entire curriculum from a single dashboard. Automate grading and focus on what matters most: teaching.'}
                </p>
              </div>

              <div className="space-y-8">
                {(activeTab === 'student'
                  ? [
                    { icon: Terminal, title: "Zero Config Labs", desc: "Instant access to professional grade IDEs." },
                    { icon: Zap, title: "Real-time Feedback", desc: "Get graded as you code. No waiting." },
                    { icon: Globe, title: "Any Language", desc: "Python, JS, C++, and more supported." }
                  ]
                  : [
                    { icon: Cpu, title: "Classroom Telemetry", desc: "Monitor student progress live." },
                    { icon: CheckCircle2, title: "Auto-grading", desc: "Scale your feedback with our engine." },
                    { icon: Briefcase, title: "LMS Integration", desc: "Seamlessly connect with your tools." }
                  ]
                ).map((item, i) => (
                  <div key={i} className="flex gap-6 group">
                    <div className="w-12 h-12 rounded-2xl bg-foreground/5 flex items-center justify-center text-foreground/40 group-hover:text-primary transition-colors flex-shrink-0">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-black text-foreground uppercase tracking-tight mb-1">{item.title}</h4>
                      <p className="text-sm text-foreground/40 font-medium">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <button className="px-10 py-5 bg-primary text-white rounded-full font-black uppercase tracking-widest text-[10px] hover:scale-105 active:scale-95 transition-all shadow-xl shadow-primary/20">
                Join as {activeTab}
              </button>
            </motion.div>
          </AnimatePresence>

          <motion.div
            key={activeTab + "-visual"}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative aspect-square lg:aspect-video rounded-[3rem] bg-foreground/5 border border-border p-8 flex items-center justify-center overflow-hidden group"
          >
            <div className="absolute inset-4 bg-background/50 backdrop-blur-3xl rounded-[2.5rem] border border-white/5 flex flex-col items-center justify-center text-center p-12 transition-transform duration-700 group-hover:scale-[1.02]">
              <div className="bg-primary/20 w-16 h-16 rounded-3xl flex items-center justify-center text-primary mb-8 animate-pulse text-2xl">
                {activeTab === 'student' ? <GraduationCap /> : <Briefcase />}
              </div>
              <h4 className="text-2xl font-black text-foreground uppercase tracking-tighter mb-4 italic">
                {activeTab === 'student' ? 'Student Dashboard' : 'Educator Console'}
              </h4>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/30">
                Ready to initialize
              </p>

              <div className="mt-8 flex gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <div className="w-2 h-2 rounded-full bg-emerald-500/40" />
                <div className="w-2 h-2 rounded-full bg-emerald-500/20" />
              </div>
            </div>

            {/* Background decorative junk for premium feel */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full translate-x-1/2 -translate-y-1/2" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/20 blur-3xl rounded-full -translate-x-1/2 translate-y-1/2" />
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default UserRoles;