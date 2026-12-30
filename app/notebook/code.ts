/**
 * 회원가입 대신 쓰는 코드. `K7M2QX-ABCD-EFGH-JKMN-PQRS`
 * 앞 여섯 자리는 모두에게 보이는 번호로, 서버가 겹치지 않는 것을 준다.
 * 뒤 열여섯 자리는 주인만 아는 열쇠다.
 */
export const ID_LENGTH = 6
export const KEY_LENGTH = 16

/** 헷갈리는 I, L, O, U를 뺀 32자 */
export const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export interface Code {
  id: string
  key: string
}

/** 띄어쓰기, 소문자, 헷갈리는 글자를 받아 준다. 형식이 틀리면 null. */
export function readCode(text: string): Code | null {
  const plain = text.toUpperCase().replace(/[\s-]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1')
  if (plain.length !== ID_LENGTH + KEY_LENGTH) return null
  if (!/^[0-9A-HJKMNP-TV-Z]+$/.test(plain)) return null
  return { id: plain.slice(0, ID_LENGTH), key: plain.slice(ID_LENGTH) }
}

export function formatKey(key: string): string {
  return key.match(/.{1,4}/g)?.join('-') ?? ''
}

export function formatCode({ id, key }: Code): string {
  return `${id}-${formatKey(key)}`
}
