import type { AchievementDefinition } from "@/types/stats";

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  {
    id: "first-comic",
    title: "Primeira HQ",
    description: "Adicione seu primeiro quadrinho à biblioteca",
    icon: "📖",
    target: 1,
  },
  {
    id: "collector",
    title: "Colecionador",
    description: "Tenha 25 títulos na biblioteca",
    icon: "📚",
    target: 25,
  },
  {
    id: "critic",
    title: "Crítico",
    description: "Avalie 10 quadrinhos",
    icon: "⭐",
    target: 10,
  },
  {
    id: "explorer",
    title: "Explorador",
    description: "Receba 20 recomendações",
    icon: "🧭",
    target: 20,
  },
  {
    id: "completionist",
    title: "Completista",
    description: "Conclua 15 leituras",
    icon: "🏆",
    target: 15,
  },
] as const;
