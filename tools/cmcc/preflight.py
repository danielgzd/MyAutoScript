"""Validate required secret structure without requests or printing values."""
import json, os, re, sys
REQUIRED = ['CMCC_APP_TOKEN', 'CMCC_PHONE', 'CMCC_PROVINCE_CODE', 'CMCC_CITY_CODE', 'CMCC_SESSION_TEMPLATE']

def check(env):
    errors = []
    for key in REQUIRED:
        if not env.get(key, '').strip():
            errors.append('缺少 ' + key)
    if errors:
        return errors
    if not re.fullmatch('1\\d{10}', env['CMCC_PHONE']):
        errors.append('CMCC_PHONE 格式错误')
    for k in ['CMCC_PROVINCE_CODE', 'CMCC_CITY_CODE']:
        if not re.fullmatch('\\d{2,6}', env[k]):
            errors.append(k + ' 必须为本号实际地区编码')
    try:
        t = json.loads(env['CMCC_SESSION_TEMPLATE'])
        if not isinstance(t, dict) or not all((t.get(k) for k in ['xk', 't', 'tel'])) or (not isinstance(t.get('reqBody'), dict)) or (not t['reqBody'].get('cellNum')):
            errors.append('登录模板缺少 tel/xk/t/reqBody.cellNum')
        elif str(t['tel']) != env['CMCC_PHONE']:
            errors.append('登录模板与手机号不一致')
    except (ValueError, TypeError):
        errors.append('CMCC_SESSION_TEMPLATE 不是合法JSON对象')
    return errors
if __name__ == '__main__':
    errors = check(os.environ)
    print('\n'.join(errors) if errors else '必填项结构校验通过（不代表服务器接受凭据）')
    sys.exit(bool(errors))
