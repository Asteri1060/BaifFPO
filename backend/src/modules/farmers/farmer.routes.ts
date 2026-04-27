import { Router } from 'express';
import { FarmerController } from './farmer.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const controller = new FarmerController();

/**
 * @swagger
 * /farmers/register:
 *   post:
 *     tags: [Farmers]
 *     summary: Register a new farmer
 *     security: [{ bearerAuth: [] }]
 */
router.post('/register', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), controller.register);

/**
 * @swagger
 * /farmers/profile:
 *   get:
 *     tags: [Farmers]
 *     summary: Get current farmer profile
 */
router.get('/profile', authorize('FARMER'), controller.getProfile);

/**
 * @swagger
 * /farmers/{id}:
 *   get:
 *     tags: [Farmers]
 *     summary: Get farmer by ID
 */
router.get('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'PROJECT_TEAM'), controller.getById);

/**
 * @swagger
 * /farmers/{id}:
 *   put:
 *     tags: [Farmers]
 *     summary: Update farmer profile
 */
router.put('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'FARMER'), controller.update);

/**
 * @swagger
 * /farmers:
 *   get:
 *     tags: [Farmers]
 *     summary: List all farmers with pagination
 */
router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'PROJECT_TEAM'), controller.list);

/**
 * @swagger
 * /farmers/{id}/transactions:
 *   get:
 *     tags: [Farmers]
 *     summary: Farmer transaction history
 */
router.get('/:id/transactions', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'FARMER'), controller.transactionHistory);

/**
 * @swagger
 * /farmers/{id}/deactivate:
 *   patch:
 *     tags: [Farmers]
 *     summary: Deactivate a farmer
 */
router.patch('/:id/deactivate', authorize('FPO_ADMIN', 'SUPER_ADMIN'), controller.deactivate);

export default router;
