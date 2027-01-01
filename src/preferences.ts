import { defaultBackground, maxInset } from "./session.ts";
import { z } from "zod";

const schemas = {
  display: z.object({
    inset: z.int().min(0).max(maxInset).catch(0),
    background: z.enum(["white", "scenery", "covers", "tone"]).catch(defaultBackground),
  }),
  audio: z.object({
    volume: z.int().min(0).max(100).catch(100),
    repeat: z.enum(["all", "one"]).catch("all"),
  }),
};

function preferences<T>(key: string, schema: z.ZodType<T>) {
  return {
    load(storage?: Pick<Storage, "getItem">): T {
      try {
        return schema.parse(JSON.parse((storage ?? localStorage).getItem(key) ?? "{}"));
      } catch {
        return schema.parse({});
      }
    },
    save(value: T, storage?: Pick<Storage, "setItem">) {
      try {
        (storage ?? localStorage).setItem(key, JSON.stringify(schema.parse(value)));
      } catch {
        // 保存できない環境でも、この画面の設定はそのまま使える。
      }
    },
  };
}

export const displayPreferences = preferences("layouts.display", schemas.display);
export const audioPreferences = preferences("layouts.audio", schemas.audio);
