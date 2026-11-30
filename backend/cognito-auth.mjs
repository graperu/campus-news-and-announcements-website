import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  RespondToAuthChallengeCommand,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const errors = {
  NotAuthorizedException: [401, 'Email hoặc mật khẩu không đúng.'],
  UserNotFoundException: [401, 'Email hoặc mật khẩu không đúng.'],
  UserNotConfirmedException: [409, 'Bạn cần xác minh email trước khi đăng nhập.'],
  UsernameExistsException: [409, 'Không thể đăng ký với email này. Hãy thử đăng nhập.'],
  InvalidPasswordException: [
    400,
    'Mật khẩu phải có ít nhất 12 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.',
  ],
  CodeMismatchException: [400, 'Mã xác minh không chính xác.'],
  ExpiredCodeException: [400, 'Mã xác minh đã hết hạn. Hãy yêu cầu mã mới.'],
  TooManyRequestsException: [429, 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.'],
  LimitExceededException: [429, 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.'],
  InvalidParameterException: [400, 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.'],
};

export async function cognitoAccountAction(client, clientId, data, fail) {
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, 'Vui lòng nhập email hợp lệ.');

  const base = { ClientId: clientId, Username: email };
  const password = () => {
    if (typeof data.password !== 'string' || !data.password || data.password.length > 256)
      fail(400, 'Vui lòng nhập mật khẩu hợp lệ.');
    return data.password;
  };
  const code = () => {
    if (typeof data.code !== 'string' || !/^\d{6}$/.test(data.code.trim()))
      fail(400, 'Vui lòng nhập mã xác minh gồm 6 chữ số.');
    return data.code.trim();
  };
  let command;
  switch (data.action) {
    case 'login':
      command = new InitiateAuthCommand({
        ClientId: clientId,
        AuthFlow: 'USER_PASSWORD_AUTH',
        AuthParameters: { USERNAME: email, PASSWORD: password() },
      });
      break;
    case 'register':
      command = new SignUpCommand({
        ...base,
        Password: password(),
        UserAttributes: [{ Name: 'email', Value: email }],
      });
      break;
    case 'confirm':
      command = new ConfirmSignUpCommand({ ...base, ConfirmationCode: code() });
      break;
    case 'resend':
      command = new ResendConfirmationCodeCommand(base);
      break;
    case 'forgot':
      command = new ForgotPasswordCommand(base);
      break;
    case 'reset':
      command = new ConfirmForgotPasswordCommand({
        ...base,
        ConfirmationCode: code(),
        Password: password(),
      });
      break;
    case 'new-password':
      if (typeof data.session !== 'string' || !data.session || data.session.length > 2048)
        fail(400, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      command = new RespondToAuthChallengeCommand({
        ClientId: clientId,
        ChallengeName: 'NEW_PASSWORD_REQUIRED',
        Session: data.session,
        ChallengeResponses: { USERNAME: email, NEW_PASSWORD: password() },
      });
      break;
    default:
      fail(400, 'Thao tác tài khoản không hợp lệ.');
  }

  let result;
  try {
    result = await client.send(command, { abortSignal: AbortSignal.timeout(10000) });
  } catch (error) {
    if (
      data.action === 'forgot' &&
      ['UserNotFoundException', 'InvalidParameterException'].includes(error.name)
    )
      return {};
    const response = errors[error.name] || [
      503,
      'Dịch vụ tài khoản tạm thời gián đoạn. Vui lòng thử lại.',
    ];
    fail(...response);
  }
  if (result.AuthenticationResult?.AccessToken)
    return { accessToken: result.AuthenticationResult.AccessToken };
  if (result.ChallengeName === 'NEW_PASSWORD_REQUIRED') return { session: result.Session };
  if (result.ChallengeName)
    fail(409, 'Tài khoản cần xác thực bổ sung. Vui lòng liên hệ ban biên tập.');
  return {};
}

export function createCognitoAccountClient(region) {
  return new CognitoIdentityProviderClient({ region, maxAttempts: 1 });
}
