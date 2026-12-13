import type {OtpChallenge} from '../../src/types';

/** Legacy challenges without this field retain their short existing expiry.
 * New real challenges require provider acceptance (not handset delivery);
 * decoys and pending or failed issuance never authorize an account. */
export function otpDeliveryAllowsVerification(challenge:OtpChallenge):boolean{
 return challenge.deliveryState===undefined||challenge.deliveryState==='accepted';
}
