import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import materialsRouter from "./materials";
import reportsRouter from "./reports";
import subjectsRouter from "./subjects";
import settingsRouter from "./settings";
import usersRouter from "./users";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(materialsRouter);
router.use(reportsRouter);
router.use(subjectsRouter);
router.use(settingsRouter);
router.use(usersRouter);

export default router;
