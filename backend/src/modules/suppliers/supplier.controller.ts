import { Response } from 'express';
import { SupplierService } from './supplier.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new SupplierService();

export class SupplierController {
  register = asyncHandler(async (req: AuthRequest, res: Response) => {
    const supplier = await service.register(req.body, req.user!.tenantId, req.user!.id);
    return successResponse(res, 'Supplier registered successfully', supplier, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', search } = req.query;
    const result = await service.list(parseInt(page as string), parseInt(limit as string), search as string);
    return successResponse(res, 'Suppliers retrieved', result.data, 200, result.meta);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const supplier = await service.getById(req.params.id as string);
    return successResponse(res, 'Supplier details retrieved', supplier);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const supplier = await service.update(req.params.id as string, req.body);
    return successResponse(res, 'Supplier updated', supplier);
  });

  addProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
    const product = await service.addProduct(req.params.id as string, req.body);
    return successResponse(res, 'Product added to catalog', product, 201);
  });

  getProducts = asyncHandler(async (req: AuthRequest, res: Response) => {
    const products = await service.getProducts(req.params.id as string);
    return successResponse(res, 'Supplier products retrieved', products);
  });

  updateProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
    const product = await service.updateProduct(req.params.productId as string, req.body);
    return successResponse(res, 'Product updated', product);
  });

  submitQuotation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const quotation = await service.submitQuotation(req.user!.id, req.body);
    return successResponse(res, 'Quotation submitted', quotation, 201);
  });

  listQuotations = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', supplierId, status } = req.query;
    const result = await service.listQuotations({
      page: parseInt(page as string), limit: parseInt(limit as string),
      supplierId: supplierId as string, status: status as string,
    });
    return successResponse(res, 'Quotations retrieved', result.data, 200, result.meta);
  });
}
