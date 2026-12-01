export type TodoItem = { id: string; title: string; done_at: string | null };
export type Todo = {
  id: string;
  title: string;
  tag: string | null;
  details: string;
  due_date: string | null;
  deadline: string | null;
  priority: number;
  labels: string[];
  done_at: string | null;
  items: TodoItem[];
  assignees: string[];
  /** ผู้รับ -> คนที่ใส่ชื่อเขา (ตัวเอง = กดรับเอง) */
  givenBy: Record<string, string | null>;
  central: boolean;
  created_by: string | null;
  commentCount: number;
  status?: "pool" | "pending" | "todo" | "doing" | "review" | "done";
  project_id?: string;
};
export type TodoMember = { id: string; name: string; photoUrl?: string; color?: string };
export type TodoData = { ready: boolean; me: string; teamId: string | null; members: TodoMember[]; todos: Todo[] };

export type TodoComment = { id: string; body: string; created_by: string | null; created_at: string };
export type TodoFile = { path: string; name: string; size: number; image: boolean; mimeType?: string; url?: string };

/** 1 = สูงสุด, 4 = ปกติ */
export const PRIORITY_COLORS: Record<number, string> = { 1: "#c8362b", 2: "#d97a22", 3: "#282b4a", 4: "#8a939b" };
