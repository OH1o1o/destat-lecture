import type { dailyVisitor, survey } from "./schema";

export type SurveyRow = typeof survey.$inferSelect;
export type Database = {
  public: {
    Tables: {
      survey: {
        Row: SurveyRow;
        Insert: typeof survey.$inferInsert;
        Update: Partial<typeof survey.$inferInsert>;
        Relationships: [];
      };
      daily_visitor: {
        Row: typeof dailyVisitor.$inferSelect;
        Insert: typeof dailyVisitor.$inferInsert;
        Update: Partial<typeof dailyVisitor.$inferInsert>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      increment_daily_visitor: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
