import type { CampaignStageConfig } from '../types/chess';

export const CAMPAIGN_STAGES: CampaignStageConfig[] = [
  {
    id: 1,
    name: 'Rookie Bot',
    title: 'Penjaga Gerbang',
    difficultyLabel: 'Pemula',
    difficultyLevel: 1,
    ratingEstimate: 450,
    description:
      'Sering bermain santai, sesekali melakukan langkah acak atau blunder ringan. Cocok untuk pemanasan.',
    portraitUrl: '/src/assets/images/ai_stage1_rookie_1798001158415.jpg',
    accentColor: '#7FA88D',
    ai: {
      depth: 1,
      quiescenceDepth: 0,
      blunderRate: 0.52,
      topNRandom: 5,
      noiseCp: 220,
      pstWeight: 0.3,
      timeLimitMs: 400,
      thinkMinMs: 420,
      thinkMaxMs: 620,
    },
  },
  {
    id: 2,
    name: 'Club Player',
    title: 'Anggota Klub',
    difficultyLabel: 'Mudah',
    difficultyLevel: 2,
    ratingEstimate: 850,
    description:
      'Mulai menjaga bidaknya dengan rapi dan langsung menghukum jika ada bidak gratis tanpa pengawalan.',
    portraitUrl: '/src/assets/images/ai_stage2_club_1798001159494.jpg',
    accentColor: '#6E9BC5',
    ai: {
      depth: 2,
      quiescenceDepth: 1,
      blunderRate: 0.2,
      topNRandom: 3,
      noiseCp: 75,
      pstWeight: 0.7,
      timeLimitMs: 700,
      thinkMinMs: 460,
      thinkMaxMs: 660,
    },
  },
  {
    id: 3,
    name: 'Tactician',
    title: 'Pengatur Taktik',
    difficultyLabel: 'Menengah',
    difficultyLevel: 3,
    ratingEstimate: 1250,
    description:
      'Fokus menguasai petak tengah, mengembangkan perwira aktif, dan aktif mencari kombinasi serangan ganda.',
    portraitUrl: '/src/assets/images/ai_stage3_tactician_1798001159975.jpg',
    accentColor: '#D49A45',
    ai: {
      depth: 3,
      quiescenceDepth: 2,
      blunderRate: 0.05,
      topNRandom: 2,
      noiseCp: 22,
      pstWeight: 1.0,
      timeLimitMs: 1100,
      thinkMinMs: 500,
      thinkMaxMs: 720,
    },
  },
  {
    id: 4,
    name: 'Master Strategist',
    title: 'Ahli Strategi',
    difficultyLabel: 'Sulit',
    difficultyLevel: 4,
    ratingEstimate: 1650,
    description:
      'Kalkulasi lebih dalam dengan tekanan posisional agresif dan hampir tidak pernah melewatkan ancaman taktis.',
    portraitUrl: '/src/assets/images/ai_stage4_master_1798001159751.jpg',
    accentColor: '#E07A48',
    ai: {
      depth: 3,
      quiescenceDepth: 3,
      blunderRate: 0,
      topNRandom: 1,
      noiseCp: 6,
      pstWeight: 1.15,
      timeLimitMs: 1800,
      thinkMinMs: 520,
      thinkMaxMs: 780,
    },
  },
  {
    id: 5,
    name: 'Grandmaster Boss',
    title: 'Raja Kastil',
    difficultyLabel: 'Ekstrem',
    difficultyLevel: 5,
    ratingEstimate: 2050,
    description:
      'Evaluasi maksimal, pertahanan baja, serta serangan balik tajam yang menghukum setiap kesalahan kecil.',
    portraitUrl: '/src/assets/images/ai_stage5_grandmaster_1798001161634.jpg',
    accentColor: '#E04F5F',
    ai: {
      depth: 4,
      quiescenceDepth: 3,
      blunderRate: 0,
      topNRandom: 1,
      noiseCp: 0,
      pstWeight: 1.25,
      timeLimitMs: 2600,
      thinkMinMs: 550,
      thinkMaxMs: 820,
    },
  },
];

export function getStageById(stageId: number): CampaignStageConfig {
  return CAMPAIGN_STAGES.find((s) => s.id === stageId) ?? CAMPAIGN_STAGES[0];
}

export function getNextStageId(currentStageId: number): number | null {
  const idx = CAMPAIGN_STAGES.findIndex((s) => s.id === currentStageId);
  if (idx === -1 || idx >= CAMPAIGN_STAGES.length - 1) {
    return null;
  }
  return CAMPAIGN_STAGES[idx + 1].id;
}
