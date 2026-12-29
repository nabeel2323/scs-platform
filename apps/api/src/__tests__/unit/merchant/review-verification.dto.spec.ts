import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { ReviewVerificationDto } from '../../../modules/merchant/dto/review-verification.dto';
describe('ReviewVerificationDto decision-specific requirements', () => {
  it('allows approval without reasons or notes', async () => { expect(await validate(Object.assign(new ReviewVerificationDto(), { decision: 'APPROVED' }))).toHaveLength(0); });
  it('requires nonblank reasons for REJECTED', async () => {
    const missing = Object.assign(new ReviewVerificationDto(), { decision: 'REJECTED' });
    const blank = Object.assign(new ReviewVerificationDto(), { decision: 'REJECTED', rejectionReasons: ['  '] });
    const valid = Object.assign(new ReviewVerificationDto(), { decision: 'REJECTED', rejectionReasons: ['Expired certificate'] });
    expect(await validate(missing)).not.toHaveLength(0); expect(await validate(blank)).not.toHaveLength(0); expect(await validate(valid)).toHaveLength(0);
  });
  it('requires nonblank notes for REVISION', async () => {
    const missing = Object.assign(new ReviewVerificationDto(), { decision: 'REVISION' });
    const blank = Object.assign(new ReviewVerificationDto(), { decision: 'REVISION', notes: '  ' });
    const valid = Object.assign(new ReviewVerificationDto(), { decision: 'REVISION', notes: 'Upload a current certificate' });
    expect(await validate(missing)).not.toHaveLength(0); expect(await validate(blank)).not.toHaveLength(0); expect(await validate(valid)).toHaveLength(0);
  });
});
