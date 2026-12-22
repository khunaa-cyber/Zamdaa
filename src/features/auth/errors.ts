type AuthErrorLike = { message?: string; code?: string; status?: number };

/** Turns Supabase auth/database errors into user-facing Mongolian messages. */
export function toAuthMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return 'Тодорхойгүй алдаа гарлаа. Дахин оролдоно уу.';
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();

  if (code === 'otp_expired' || code === 'invalid_confirmation' || code === 'otp_disabled' || code === 'flow_state_not_found' || code === 'flow_state_expired' || code === 'bad_code_verifier') {
    return 'Баталгаажуулах холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Нэвтрэх хуудсаас шинэ холбоос авна уу.';
  }
  if (code === 'email_address_not_authorized' || message.includes('error sending confirmation email') || message.includes('error sending email')) {
    return 'Баталгаажуулах захидал илгээж чадсангүй. Түр хүлээгээд дахин хүснэ үү. Давтагдвал тусламж авна уу.';
  }

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'И-мэйл эсвэл нууц үг буруу байна.';
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'И-мэйлээ баталгаажуулаагүй байна. Ирсэн захидлын холбоос дээр дарна уу.';
  }
  if (code === 'user_already_exists' || code === 'email_exists' || message.includes('already registered')) {
    return 'Энэ и-мэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.';
  }
  if (code === 'same_password' || message.includes('should be different')) {
    return 'Шинэ нууц үг өмнөхөөсөө өөр байх ёстой.';
  }
  if (code === 'weak_password' || message.includes('password should')) {
    return 'Нууц үг хэт сул байна. Илүү урт, үсэг тоо холилдсон нууц үг сонгоно уу.';
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error.status === 429) {
    return 'Хэт олон оролдлого хийлээ. Түр хүлээгээд дахин оролдоно уу.';
  }
  if (code === 'signup_disabled') {
    return 'Шинэ бүртгэл одоогоор хаалттай байна.';
  }
  if (code === '23505') {
    return 'Энэ утасны дугаар өөр бүртгэлд ашиглагдаж байна.';
  }
  if (message.includes('gender is locked')) {
    return 'Хүйсээ нэг удаа сонгосон тул өөрчлөх боломжгүй.';
  }
  if (message.includes('failed to fetch') || message.includes('network')) {
    return 'Сүлжээний алдаа. Интернэт холболтоо шалгана уу.';
  }
  // 502+ comes from the gateway, e.g. while a paused Supabase project is waking up. A plain 500 is a real server bug.
  if (error.status !== undefined && error.status >= 502) {
    return 'Сервер түр ажиллахгүй байна. Хэдэн минутын дараа дахин оролдоно уу.';
  }
  return 'Алдаа гарлаа. Дахин оролдоно уу.';
}
