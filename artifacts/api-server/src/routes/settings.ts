import { Router, type IRouter } from "express";
import {
  GetSettingsResponse,
  UpdateSettingsBody,
  UpdateSettingsResponse,
} from "@workspace/api-zod";
import { getSettings, setSetting } from "../lib/store";

const router: IRouter = Router();

router.get("/settings", async (_req, res) => {
  res.json(GetSettingsResponse.parse(await getSettings()));
});

router.put("/settings", async (req, res) => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  await setSetting("defaultPrice", String(parsed.data.defaultPrice));
  await setSetting("currentYear", parsed.data.currentYear);
  res.json(UpdateSettingsResponse.parse(await getSettings()));
});

export default router;
