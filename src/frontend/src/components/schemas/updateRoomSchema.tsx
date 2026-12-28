import z from "zod";

export const updateRoomSchema = z.object({
  id: z.string(),
  title: z.string().min(4, "Min 4 characters for title").max(40, "Max 40 characters for title").nullish(),
  category: z.string().min(1, "Select a category").max(32),
  isPublic: z.boolean(),
});

export type UpdateRoomRequest = z.infer<typeof updateRoomSchema>;
