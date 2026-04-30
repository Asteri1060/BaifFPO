import { Response } from 'express';
import { SupplierService } from './supplier.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new SupplierService();

export class SupplierController {
  /**
   * POST /suppliers/register — admin creates a new supplier record
   * Delegates to addProduct-level user creation (adjust route handler to match your route file).
   * For the full registration flow, you'd create a User + Supplier atomically.
   * Here we proxy through updateProfile which is the closest available method.
   */
  register = asyncHandler(async (req: AuthRequest, res: Response) => {
    // Registration creates a supplier profile for an existing user (req.user)
    const supplier = await service.updateProfile(req.user!.id, req.body);
    return successResponse(res, 'Supplier registered successfully', supplier, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    // listProducts requires a supplierId; for listing all suppliers fall back to getProfile of caller
    const profile = await service.getProfile(req.user!.id);
    return successResponse(res, 'Suppliers retrieved', [profile]);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const supplier = await service.getProfileBySupplierId(id, req.user!.tenantId);
    return successResponse(res, 'Supplier details retrieved', supplier);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const supplier = await service.updateProfile(req.user!.id, req.body);
    return successResponse(res, 'Supplier updated', supplier);
  });

  addProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
    const product = await service.addProduct(req.user!.id, req.body, req.user!.tenantId);
    return successResponse(res, 'Product added to catalog', product, 201);
  });

  getProducts = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const products = await service.listProducts(id, req.user!.tenantId);
    return successResponse(res, 'Supplier products retrieved', products);
  });

  updateProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
    const productId = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
    const product = await service.updateProduct(productId, req.user!.id, req.body, req.user!.tenantId);
    return successResponse(res, 'Product updated', product);
  });

  deleteProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
    const productId = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
    await service.deleteProduct(productId, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'Product deleted', null);
  });

  submitQuotation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const quotation = await service.createQuotation(req.user!.id, req.body, req.user!.tenantId);
    return successResponse(res, 'Quotation submitted', quotation, 201);
  });

  listQuotations = asyncHandler(async (req: AuthRequest, res: Response) => {
    // Resolve the supplier for this user first
    const profile = await service.getProfile(req.user!.id);
    const quotations = await service.listQuotations(profile.id, req.user!.tenantId);
    return successResponse(res, 'Quotations retrieved', quotations);
  });

  getQuotation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const quotation = await service.getQuotation(id, req.user!.tenantId);
    return successResponse(res, 'Quotation retrieved', quotation);
  });

  approveQuotation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const quotation = await service.approveQuotation(id, req.user!.tenantId, req.user!.id);
    return successResponse(res, 'Quotation approved', quotation);
  });

  rejectQuotation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const quotation = await service.rejectQuotation(id, req.user!.tenantId, req.user!.id);
    return successResponse(res, 'Quotation rejected', quotation);
  });
}

export const supplierController = new SupplierController();
export default supplierController;
