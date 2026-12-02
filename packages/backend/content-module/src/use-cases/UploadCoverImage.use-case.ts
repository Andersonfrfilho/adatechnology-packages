/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Upload da capa: mesma regra do upload de imagem do corpo (`UploadImageUseCase`).
 */

import { UploadImageUseCase, type UploadImageParams, type UploadImageResult } from './UploadImage.use-case'

export type UploadCoverImageParams = UploadImageParams
export type UploadCoverImageResult = UploadImageResult

export class UploadCoverImageUseCase extends UploadImageUseCase {}
