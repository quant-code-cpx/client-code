/** 仅允许无认证材料的成功响应成为演示样本。 */
export function validateMockResponse(response, token = '') {
  if (response?.code !== 0 || !Object.hasOwn(response, 'data')) {
    throw new Error('样本必须为 code 为 0 且包含 data 的响应');
  }
  JSON.stringify(response, (key, value) => {
    if (
      /^(?:accessToken|refreshToken|token|authorization|cookie|setCookie|.*password|apiKey|clientSecret)$/i.test(
        key.replace(/[-_]/g, '')
      ) ||
      (typeof value === 'string' && ((token && value.includes(token)) || /^Bearer\s+/i.test(value)))
    ) {
      throw new Error('样本含认证材料，请先脱敏');
    }
    return value;
  });
}
