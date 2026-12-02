import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export class PresignDocumentUploadDto {
  @IsUUID()
  orgId!: string;

  @IsOptional()
  @IsUUID()
  storeId?: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[^/\\]+$/)
  fileName!: string;

  @IsIn(DOCUMENT_MIME_TYPES)
  mimeType!: string;
}
