import React from 'react';
import { useParams } from 'react-router-dom';
import { AiGatewayRequestDetail } from '../../scenes/aiGateway/requests/requestPage';

export let AiGatewayRequestPage = () => {
  let { inferenceLogId } = useParams();

  return <AiGatewayRequestDetail key={inferenceLogId} inferenceLogId={inferenceLogId!} />;
};
