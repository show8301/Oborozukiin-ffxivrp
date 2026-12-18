// Public DTO deliberately excludes service revenue, salary and account data.
export type StaffRanking = {
  month: string;
  entries: { staffId: string; nickname: string; imageId: string | null; rank: number }[];
};
