import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import projectsRouter from "./projects";
import capexItemsRouter from "./capexItems";
import budgetRequestsRouter from "./budgetRequests";
import reallocationsRouter from "./reallocations";
import purchaseOrdersRouter from "./purchaseOrders";
import paymentRequestsRouter from "./paymentRequests";
import forecastsRouter from "./forecasts";
import attachmentsRouter from "./attachments";
import poAssetsRouter from "./poAssets";
import dashboardRouter from "./dashboard";
import assetRequestsRouter from "./assetRequests";
import importBudgetRouter from "./importBudget";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(projectsRouter);
router.use(capexItemsRouter);
router.use(budgetRequestsRouter);
router.use(reallocationsRouter);
router.use(purchaseOrdersRouter);
router.use(paymentRequestsRouter);
router.use(forecastsRouter);
router.use(attachmentsRouter);
router.use(poAssetsRouter);
router.use(dashboardRouter);
router.use(assetRequestsRouter);
router.use(importBudgetRouter);

export default router;
