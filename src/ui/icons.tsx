import { Activity, Bed, BookOpen, Brain, Briefcase, ClipboardList, Clock, CircleCheck, Code, Droplet, Dumbbell, Gamepad2, GraduationCap, Heart, Languages, Moon, Music, Repeat, Rocket, Shield, Smartphone, Sprout, Star, Sun, Target, Trophy, Users, Wallet, Wind, Zap, type LucideIcon } from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  shield: Shield, activity: Activity, dumbbell: Dumbbell, brain: Brain, graduation: GraduationCap, languages: Languages, code: Code,
  briefcase: Briefcase, wallet: Wallet, star: Star, zap: Zap, clock: Clock, moon: Moon, repeat: Repeat, sprout: Sprout, phoneoff: Smartphone,
  target: Target, clipboard: ClipboardList, check: CircleCheck, gamepad: Gamepad2, book: BookOpen, trophy: Trophy, bed: Bed, wind: Wind,
  droplet: Droplet, sun: Sun, users: Users, heart: Heart, music: Music, rocket: Rocket,
};
export const PICK = ['star', 'activity', 'dumbbell', 'book', 'brain', 'moon', 'sun', 'droplet', 'heart', 'target', 'zap', 'clock', 'languages', 'code', 'wallet', 'music', 'bed', 'wind', 'users', 'shield'];
export function Ico({ n, s = 21 }: { n: string; s?: number }) { const C = ICONS[n] ?? Star; return <C size={s} strokeWidth={2.1} aria-hidden />; }
