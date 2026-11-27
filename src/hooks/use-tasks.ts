"use client";

import { useMemo } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { compressImage, deleteImage, forgetImageUrl, putImage } from "@/lib/image-store";
import {
  INBOX,
  newId,
  nextDue,
  normalizeTask,
  parseJson,
  type Priority,
  type Project,
  type Repeat,
  type Task,
  type TaskImage,
} from "@/lib/tasks";

export type NewTask = {
  title: string;
  due?: string | null;
  time?: string | null;
  repeat?: Repeat | null;
  priority?: Priority;
  project?: string;
  notes?: string;
};

type TaskPatch = Partial<Omit<Task, "id" | "createdAt">>;

function parseTasks(raw: string | null): Task[] {
  const parsed = parseJson<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (item): item is Partial<Task> & Pick<Task, "id" | "title"> =>
        Boolean(item) && typeof item === "object" && typeof (item as Task).id === "string" && typeof (item as Task).title === "string",
    )
    .map(normalizeTask);
}

function parseProjects(raw: string | null): Project[] {
  const parsed = parseJson<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is Project =>
      Boolean(item) && typeof item === "object" && typeof (item as Project).id === "string" && typeof (item as Project).name === "string",
  );
}

/** งาน + โปรเจกต์ของผู้ใช้ ใช้ร่วมกันระหว่างหน้า /tasks และปฏิทิน */
export function useTasks(userKey: string) {
  const [rawTasks, setRawTasks] = useLocalStorage(`calender:${userKey}:tasks`);
  const [rawProjects, setRawProjects] = useLocalStorage(`calender:${userKey}:projects`);

  const tasks = useMemo(() => parseTasks(rawTasks), [rawTasks]);
  const projects = useMemo(() => parseProjects(rawProjects), [rawProjects]);

  const mutate = (fn: (all: Task[]) => Task[]) =>
    setRawTasks((prev) => {
      const next = fn(parseTasks(prev));
      return next.length ? JSON.stringify(next) : null;
    });

  const addTask = (input: NewTask) => {
    const title = input.title.trim();
    if (!title) return;
    // ตั้งให้ทำซ้ำหรือใส่เวลาแต่ไม่ระบุวัน → ใช้วันนี้ (คำนวณฝั่งผู้เรียก) — ที่นี่เก็บตามที่ส่งมา
    const task = normalizeTask({
      id: newId(),
      title,
      notes: input.notes ?? "",
      due: input.due ?? null,
      time: input.time ?? null,
      repeat: input.repeat ?? null,
      priority: input.priority ?? 4,
      project: input.project ?? INBOX,
      createdAt: new Date().toISOString(),
    });
    mutate((all) => [...all, task]);
  };

  const updateTask = (id: string, patch: TaskPatch) =>
    mutate((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const toggleTask = (id: string) =>
    mutate((all) =>
      all.map((t) =>
        t.id === id ? { ...t, done: !t.done, doneAt: t.done ? null : new Date().toISOString() } : t,
      ),
    );

  /**
   * ติ๊กงานว่าเสร็จ: งานทำซ้ำจะเลื่อนไปรอบถัดไป (และรีเซ็ตงานย่อย) แทนที่จะหายไป
   * คืนฟังก์ชัน "เลิกทำ" ที่ย้อนกลับสิ่งที่เพิ่งทำ
   */
  const completeTask = (task: Task, today: string): (() => void) => {
    if (!task.done && task.repeat && task.due) {
      const prev = { due: task.due, subtasks: task.subtasks };
      updateTask(task.id, {
        due: nextDue(task.due, task.repeat, today),
        subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
      });
      return () => updateTask(task.id, prev);
    }
    toggleTask(task.id);
    return () => toggleTask(task.id);
  };

  const deleteTask = (id: string) => {
    let imagesToDelete: TaskImage[] = [];
    mutate((all) => {
      const target = all.find((t) => t.id === id);
      if (target) imagesToDelete = target.images;
      return all.filter((t) => t.id !== id);
    });
    imagesToDelete.forEach((img) => {
      forgetImageUrl(img.id);
      deleteImage(img.id).catch(() => {});
    });
  };

  // ---- งานย่อย ----
  const subtaskMutate = (taskId: string, fn: (subs: Task["subtasks"]) => Task["subtasks"]) =>
    mutate((all) => all.map((t) => (t.id === taskId ? { ...t, subtasks: fn(t.subtasks) } : t)));

  const addSubtask = (taskId: string, title: string) => {
    const clean = title.trim();
    if (clean) subtaskMutate(taskId, (subs) => [...subs, { id: newId(), title: clean, done: false }]);
  };
  const toggleSubtask = (taskId: string, subId: string) =>
    subtaskMutate(taskId, (subs) => subs.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)));
  const deleteSubtask = (taskId: string, subId: string) =>
    subtaskMutate(taskId, (subs) => subs.filter((s) => s.id !== subId));

  // ---- รูปภาพ ----
  /** ย่อรูปแล้วเก็บลง IndexedDB จากนั้นผูกกับงาน — คืนจำนวนรูปที่เพิ่มไม่สำเร็จ */
  const addImages = async (taskId: string, files: File[]): Promise<number> => {
    const added: TaskImage[] = [];
    let failed = 0;
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        failed++;
        continue;
      }
      try {
        const blob = await compressImage(file);
        const id = newId();
        await putImage(id, blob);
        added.push({ id, name: file.name });
      } catch {
        failed++;
      }
    }
    if (added.length) {
      let attached = false;
      mutate((all) =>
        all.map((t) => {
          if (t.id !== taskId) return t;
          attached = true;
          return { ...t, images: [...t.images, ...added] };
        }),
      );
      // ถ้าระหว่างอัปโหลดงานถูกลบไปแล้ว ให้ลบรูปที่เพิ่งเก็บออกเพื่อไม่ให้ค้างใน IndexedDB
      if (!attached) {
        added.forEach((img) => {
          forgetImageUrl(img.id);
          deleteImage(img.id).catch(() => {});
        });
      }
    }
    return failed;
  };

  const removeImage = (taskId: string, imageId: string) => {
    forgetImageUrl(imageId);
    deleteImage(imageId).catch(() => {});
    mutate((all) =>
      all.map((t) => (t.id === taskId ? { ...t, images: t.images.filter((i) => i.id !== imageId) } : t)),
    );
  };

  // ---- โปรเจกต์ ----
  const addProject = (name: string): string | null => {
    const clean = name.trim().replace(/\s+/g, "-");
    if (!clean || projects.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return null;
    const project: Project = { id: newId(), name: clean };
    setRawProjects((prev) => JSON.stringify([...parseProjects(prev), project]));
    return project.id;
  };

  /** ลบโปรเจกต์ → งานในโปรเจกต์ย้ายกลับ Inbox (ไม่ลบงาน) */
  const deleteProject = (id: string) => {
    mutate((all) => all.map((t) => (t.project === id ? { ...t, project: INBOX } : t)));
    setRawProjects((prev) => {
      const next = parseProjects(prev).filter((p) => p.id !== id);
      return next.length ? JSON.stringify(next) : null;
    });
  };

  return {
    tasks,
    projects,
    addTask,
    updateTask,
    toggleTask,
    completeTask,
    deleteTask,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    addImages,
    removeImage,
    addProject,
    deleteProject,
  };
}
