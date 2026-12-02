import { IsIn, IsString, Matches, MaxLength } from 'class-validator';

const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export class PresignDocumentUploadDto {
  @IsString()
  @MaxLength(255)
  @Matches(/^[^/\\]+$/)
  fileName!: string;

  @IsIn(DOCUMENT_MIME_TYPES)
  mimeType!: string;
}
