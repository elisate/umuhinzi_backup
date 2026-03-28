import express from "express";
import { getAllCrops, getCropById, updateCrop, deleteCrop } from "../controllers/cropAdminController";
// import { verifyAdmin } from "../middlewares/authMiddleware";

const router = express.Router();

router.get("/", /* verifyAdmin, */ getAllCrops);
router.get("/:id", /* verifyAdmin, */ getCropById);
router.put("/:id", /* verifyAdmin, */ updateCrop);
router.delete("/:id", /* verifyAdmin, */ deleteCrop);



export default router;
