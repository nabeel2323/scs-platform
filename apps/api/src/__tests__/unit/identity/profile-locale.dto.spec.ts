import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { UpdateProfileDto } from '../../../modules/identity/dto/profile.dto';
import { DEFAULT_USER_LOCALE, USER_LOCALES } from '../../../modules/identity/identity.schema';

describe('UpdateProfileDto locale contract', () => {
  it('uses Arabic as the new-user locale and exposes only Arabic and English', () => {
    expect(DEFAULT_USER_LOCALE).toBe('ar');
    expect(USER_LOCALES).toEqual(['ar', 'en']);
  });

  it.each(['ar', 'en'])('accepts supported locale %s', async (locale) => {
    const dto = Object.assign(new UpdateProfileDto(), { locale });
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each(['fr', 'ar-SA', 'EN-us', ''])('rejects unsupported locale %s', async (locale) => {
    const dto = Object.assign(new UpdateProfileDto(), { locale });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'locale')).toBe(true);
  });

  it('allows locale to be omitted from a partial profile update', async () => {
    expect(await validate(new UpdateProfileDto())).toHaveLength(0);
  });
});
