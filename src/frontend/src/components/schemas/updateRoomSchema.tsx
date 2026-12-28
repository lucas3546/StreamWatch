import z from "zod";
import { categories } from "../types/CategoryType";

export const updateRoomSchema = z.object({
  id: z.string(),
  title: z.string().min(4, "Min 4 characters for title").max(40, "Max 40 characters for title").nullish(),
  category: z.enum(categories),
  isPublic: z.boolean(),
});

export type UpdateRoomRequest = z.infer<typeof updateRoomSchema>;
