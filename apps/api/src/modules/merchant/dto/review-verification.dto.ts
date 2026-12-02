import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNotEmpty, IsString,
  Matches, MaxLength, ValidateIf,
} from 'class-validator';

export class ReviewVerificationDto {
  @IsIn(['APPROVED', 'REJECTED', 'REVISION'])
  decision!: 'APPROVED' | 'REJECTED' | 'REVISION';

  @ValidateIf((value: ReviewVerificationDto) => value.decision === 'REVISION' || value.notes !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Reviewer notes must contain non-whitespace text' })
  @MaxLength(5000)
  notes?: string;

  @ValidateIf((value: ReviewVerificationDto) => value.decision === 'REJECTED' || value.rejectionReasons !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @Matches(/\S/, { each: true, message: 'Rejection reasons must contain non-whitespace text' })
  @MaxLength(500, { each: true })
  rejectionReasons?: string[];
}
