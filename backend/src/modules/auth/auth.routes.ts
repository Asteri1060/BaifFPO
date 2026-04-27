import { Router } from 'express';
import { authController } from './auth.controller';

const router = Router();

/**
 * @route   POST /api/v1/auth/login
 * @desc    Login with mobile and password/otp
 * @access  Public
 */
router.post('/login', authController.login);

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Refresh access token using refresh token
 * @access  Public
 */
router.post('/refresh', authController.refresh);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user and invalidate refresh token
 * @access  Public
 */
router.post('/logout', authController.logout);

/**
 * @route   POST /api/v1/auth/request-otp
 * @desc    Request OTP for mobile login
 * @access  Public
 */
router.post('/request-otp', authController.requestOtp);

export default router;
